from datetime import timedelta

from django.contrib.auth.models import User
from django.db.models import Exists, OuterRef, Q
from django.utils import timezone

from .models import CompanyEmployeeProfile, KioskPunch, Shift, offline_pin_verifier, pin_lookup_hash

# A helper may use the other shop's tablet this long before and after a shift planned there.
HELPER_WINDOW = timedelta(hours=24)


def people_at(location, moment=None):
    """Who may clock in on this location's tablet: its own staff, people with a shift there around
    `moment`, and whoever clocked in there and is still clocked in."""
    moment = moment or timezone.now()
    helps = Shift.objects.filter(
        employee=OuterRef('pk'), location=location, status='PUBLISHED',
        start_time__lte=moment + HELPER_WINDOW, end_time__gte=moment - HELPER_WINDOW)
    still_in = KioskPunch.objects.filter(
        employee=OuterRef('pk'), location=location, action='IN',
        time_entry__clock_out__isnull=True, time_entry__is_void=False)
    return CompanyEmployeeProfile.objects.filter(
        Q(location=location) | Exists(helps) | Exists(still_in), company_id=location.company_id)


def find_employee_by_pin(company, pin, location=None):
    """The person with this PIN; with `location`, only those who may clock in there."""
    lookup = pin_lookup_hash(company.id, pin)
    people = people_at(location) if location else CompanyEmployeeProfile.objects.all()
    people = people.filter(
        company=company,
        pin_lookup=lookup,
        user__is_active=True,
    )
    employee = people.exclude(pin_hash='').select_related('user').first()
    if employee and employee.check_pin(pin):
        if not employee.pin_offline:  # PINs set before offline mode existed
            employee.pin_offline = offline_pin_verifier(company.id, pin)
            employee.save(update_fields=['pin_offline'])
        return employee
    return None


def unused_username(email):
    base = email.split('@')[0][:140]
    username, n = base, 1
    while User.objects.filter(username__iexact=username).exists():
        n += 1
        username = f'{base}{n}'
    return username
