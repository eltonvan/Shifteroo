"""Turning clock actions from the tablet or a phone into time entries."""
from datetime import timedelta

from django.utils import timezone

from .models import AuditLog, CompanyEmployeeProfile, TimeEntry

# Longer than this is more likely a forgotten clock-out than a real shift.
SUSPICIOUS_HOURS = 16


class PunchRejected(Exception):
    pass


def open_entry(employee):
    return TimeEntry.objects.filter(employee=employee, clock_out__isnull=True, is_void=False).first()


def apply_punch(employee, action, at, break_minutes, source):
    """Create or close an entry. Call inside a transaction."""
    # Serialises concurrent punches of one person.
    CompanyEmployeeProfile.objects.select_for_update().get(pk=employee.pk)
    entry = open_entry(employee)

    if action == 'IN':
        if entry:
            raise PunchRejected('Bereits eingestempelt')
        if TimeEntry.objects.filter(employee=employee, is_void=False, clock_in__lte=at, clock_out__gt=at).exists():
            raise PunchRejected('Überschneidet sich mit einer vorhandenen Zeit')
        entry = TimeEntry.objects.create(employee=employee, clock_in=at, status='PENDING')
        change, payload = 'CREATE', {'clock_in': str(at)}
    else:
        if not entry or entry.clock_in >= at:
            raise PunchRejected('Keine offene Buchung zum Ausstempeln')
        worked = at - entry.clock_in
        if break_minutes and timedelta(minutes=break_minutes) >= worked:
            raise PunchRejected('Die Pause ist länger als die Arbeitszeit')
        entry.clock_out = at
        entry.break_minutes = break_minutes
        if entry.status == 'APPROVED':  # nobody can have approved hours that did not exist yet
            entry.status, entry.approved_by = 'PENDING', None
        # Punches from an offline tablet arrive late and may cover time booked in the meantime.
        overlaps = TimeEntry.objects.filter(
            employee=employee, is_void=False, clock_in__lt=at, clock_out__gt=entry.clock_in,
        ).exclude(pk=entry.pk).exists()
        if overlaps or worked > timedelta(hours=SUSPICIOUS_HOURS):
            entry.status = 'FLAGGED'
        entry.save(update_fields=['clock_out', 'break_minutes', 'status', 'approved_by', 'updated_at'])
        change, payload = 'UPDATE', {'clock_out': str(at), 'break_minutes': break_minutes}

    AuditLog.objects.create(
        time_entry=entry, changed_by=None, action=change,
        payload={**payload, **source, 'received_at': str(timezone.now())},
    )
    return entry
