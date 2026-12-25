"""Working-time rules (ArbZG) in one place.

Shift planning, the time-entry checks and both compliance reports use these,
so a rule can only be wrong everywhere or right everywhere.

Everything one person starts on one local day is one working day, also when it is split (lunch
and dinner service): the gap in between is a break. Rest is what lies between two working days.
"""
from collections import defaultdict
from dataclasses import dataclass
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from config.compliance import LAW

# Entries this far before a period can still matter for the rest at its beginning.
LOOK_BACK = timedelta(days=2)


def hours_text(hours) -> str:
    return f'{float(hours):.1f}'.replace('.', ',')


def _hours(seconds) -> Decimal:
    return Decimal(str(seconds)) / Decimal(3600)


def span_hours(start, end) -> Decimal:
    """Time between coming and going, breaks included."""
    return _hours((end - start).total_seconds())


def worked_hours(start, end, break_minutes) -> Decimal:
    """Working time: the span minus the break (ArbZG § 2)."""
    return max(span_hours(start, end) - Decimal(break_minutes or 0) / 60, Decimal(0))


def required_break_minutes(worked) -> int:
    """Minimum break for this many hours of work (without breaks), ArbZG § 4."""
    if worked > LAW['BREAK_TIER_2_THRESHOLD_HOURS']:
        return LAW['BREAK_TIER_2_REQUIRED_MINUTES']
    if worked > LAW['BREAK_TIER_1_THRESHOLD_HOURS']:
        return LAW['BREAK_TIER_1_REQUIRED_MINUTES']
    return 0


def exceeds_daily_max(hours) -> bool:
    return hours > LAW['ARBZG_MAX_DAILY_HOURS']


def rest_short(previous_end, next_start) -> Decimal | None:
    """Hours of rest if below the minimum, else None."""
    rest = _hours((next_start - previous_end).total_seconds())
    return rest if rest < LAW['ARBZG_MIN_REST_HOURS'] else None


@dataclass
class WorkingDay:
    """One person's work on one day. `parts` are (start, end, break_minutes), by start."""
    parts: list

    @property
    def start(self):
        return self.parts[0][0]

    @property
    def end(self):
        return max(end for _, end, _ in self.parts)

    @property
    def worked(self) -> Decimal:
        return sum((worked_hours(*part) for part in self.parts), Decimal(0))

    @property
    def break_minutes(self) -> int:
        """Recorded breaks plus gaps between the parts that are long enough to count."""
        gaps = ((later[0] - earlier[1]).total_seconds() // 60 for earlier, later in zip(self.parts, self.parts[1:]))
        return sum(part[2] or 0 for part in self.parts) + int(sum(g for g in gaps if g >= LAW['BREAK_SEGMENT_MINUTES']))

    @property
    def break_problem(self) -> str | None:
        needed = required_break_minutes(self.worked)
        if self.break_minutes < needed:
            return f'Pause zu kurz: {self.break_minutes} Min. < {needed} Min.'
        # A long gap later in the day does not make up for a long stretch without any break.
        limit = LAW['BREAK_TIER_1_THRESHOLD_HOURS']
        if any(worked_hours(*part) > limit and (part[2] or 0) < LAW['BREAK_SEGMENT_MINUTES'] for part in self.parts):
            return f'Mehr als {limit} Stunden am Stück ohne Pause'
        return None


def _row(employee, entry, message, kind):
    return {
        'employee_id': employee.id,
        'employee_name': str(employee),
        'entry_id': entry.id,
        'date': timezone.localdate(entry.clock_in).isoformat(),
        'violation': message,
        'type': kind,
    }


def find_violations(entries, since=None):
    """Rule breaches in time entries (with `employee__user` loaded).

    `since`: leave out breaches before this day. The entries should then reach back LOOK_BACK
    further, so that the rest before the first day can be judged.
    """
    by_employee = defaultdict(list)
    for entry in entries:
        if entry.clock_out and not entry.is_void:
            by_employee[entry.employee_id].append(entry)

    found = []
    for rows in by_employee.values():
        rows.sort(key=lambda e: e.clock_in)
        employee = rows[0].employee
        per_day = {}
        for entry in rows:
            per_day.setdefault(timezone.localdate(entry.clock_in), []).append(entry)

        previous = None
        for group in per_day.values():
            day, last = WorkingDay([(e.clock_in, e.clock_out, e.break_minutes) for e in group]), group[-1]
            if day.break_problem:
                found.append(_row(employee, last, day.break_problem, 'break_deficit'))
            if exceeds_daily_max(day.worked):
                found.append(_row(
                    employee, last,
                    f'Tageshöchstarbeitszeit: {hours_text(day.worked)} Std. > {LAW["ARBZG_MAX_DAILY_HOURS"]} Std.',
                    'daily_hours'))
            rest = rest_short(previous.end, day.start) if previous else None
            if rest is not None:
                found.append(_row(
                    employee, group[0],
                    f'Ruhezeit: {hours_text(max(rest, 0))} Std. < {LAW["ARBZG_MIN_REST_HOURS"]} Std.',
                    'rest_period'))
            previous = day
    if since:
        found = [row for row in found if row['date'] >= since.isoformat()]
    return found


def warnings_for(entries, moment):
    """Texts about the working day `moment` belongs to, and about the rest before the next one.

    For telling a manager right after saving. Recorded time is never refused for these reasons:
    what was worked has to be recorded as it was (ArbZG § 16), also when it broke a rule.
    """
    day = timezone.localdate(moment)
    following = (day + timedelta(days=1)).isoformat()
    return [row['violation'] for row in find_violations(entries)
            if row['date'] == day.isoformat() or (row['date'] == following and row['type'] == 'rest_period')]
