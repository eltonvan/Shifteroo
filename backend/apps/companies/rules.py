"""Working-time rules (ArbZG) in one place.

Shift planning, the time-entry checks and both compliance reports use these,
so a rule can only be wrong everywhere or right everywhere.
"""
from collections import defaultdict
from decimal import Decimal

from django.utils import timezone

from config.compliance import STATUTORY_DEFAULTS as LAW


def _hours(seconds) -> Decimal:
    return Decimal(str(seconds)) / Decimal(3600)


def span_hours(start, end) -> Decimal:
    """Time between coming and going, breaks included."""
    return _hours((end - start).total_seconds())


def worked_hours(start, end, break_minutes) -> Decimal:
    """Working time: the span minus the break (ArbZG § 2)."""
    return max(span_hours(start, end) - Decimal(break_minutes or 0) / 60, Decimal(0))


def required_break_minutes(start, end) -> int:
    """Minimum break. The law asks for it only when 6 / 9 hours are exceeded."""
    span = span_hours(start, end)
    if span > LAW['BREAK_TIER_2_THRESHOLD_HOURS']:
        return LAW['BREAK_TIER_2_REQUIRED_MINUTES']
    if span > LAW['BREAK_TIER_1_THRESHOLD_HOURS']:
        return LAW['BREAK_TIER_1_REQUIRED_MINUTES']
    return 0


def exceeds_daily_max(hours) -> bool:
    return hours > LAW['ARBZG_MAX_DAILY_HOURS']


def rest_short(previous_end, next_start) -> Decimal | None:
    """Hours of rest if below the minimum, else None."""
    rest = _hours((next_start - previous_end).total_seconds())
    return rest if rest < LAW['ARBZG_MIN_REST_HOURS'] else None


def _row(employee, entry, message, kind):
    return {
        'employee_id': employee.id,
        'employee_name': str(employee),
        'entry_id': entry.id,
        'date': timezone.localdate(entry.clock_in).isoformat(),
        'violation': message,
        'type': kind,
    }


def find_violations(entries):
    """Rule breaches in time entries (with `employee__user` loaded).

    The daily limit counts everything worked on one local day, however many
    entries that is. Rest is measured from the previous entry of the person.
    """
    by_employee = defaultdict(list)
    for entry in entries:
        if entry.clock_out and not entry.is_void:
            by_employee[entry.employee_id].append(entry)

    found = []
    for rows in by_employee.values():
        rows.sort(key=lambda e: e.clock_in)
        employee = rows[0].employee
        per_day = defaultdict(lambda: [Decimal(0), None])

        for entry in rows:
            needed = required_break_minutes(entry.clock_in, entry.clock_out)
            if entry.break_minutes < needed:
                found.append(_row(employee, entry, f'Pause zu kurz: {entry.break_minutes} Min. < {needed} Min.',
                                  'break_deficit'))
            day = per_day[timezone.localdate(entry.clock_in)]
            day[0] += worked_hours(entry.clock_in, entry.clock_out, entry.break_minutes)
            day[1] = entry

        for total, last in per_day.values():
            if exceeds_daily_max(total):
                found.append(_row(
                    employee, last,
                    f'Tageshöchstarbeitszeit: {round(float(total), 1)} Std. > {LAW["ARBZG_MAX_DAILY_HOURS"]} Std.',
                    'daily_hours'))

        for previous, current in zip(rows, rows[1:]):
            rest = rest_short(previous.clock_out, current.clock_in)
            if rest is not None:
                found.append(_row(
                    employee, current,
                    f'Ruhezeit: {round(float(rest), 1)} Std. < {LAW["ARBZG_MIN_REST_HOURS"]} Std.',
                    'rest_period'))
    return found
