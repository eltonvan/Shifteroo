from django.contrib.auth.models import User
from apps.companies.models import (
    Company, Location, CompanyEmployeeProfile, Shift, TimeEntry,
    AuditLog, KioskDevice, DevicePairingCode,
)
from apps.subscriptions.models import Subscription
from apps.tasks.models import Task, TimesheetEntry, TimeCard
from datetime import datetime, timedelta
from django.utils import timezone


def create_user(username='testuser', email='test@example.com', password='testpass123', **kwargs):
    return User.objects.create_user(
        username=username, email=email, password=password, **kwargs
    )


_company_counter = 0


def create_company(name='Test Company', address='123 Test St', tax_id=None):
    global _company_counter
    _company_counter += 1
    if tax_id is None:
        tax_id = f'TST{_company_counter:04d}'
    return Company.objects.create(name=name, address=address, tax_id=tax_id)


def create_location(company, name='Test Location', address='456 Test Ave',
                    geofence_radius=100.0, coordinates='40.7128,-74.0060'):
    return Location.objects.create(
        company=company, name=name, address=address,
        geofence_radius=geofence_radius, coordinates=coordinates,
    )


def create_employee_profile(user, company, location, contract_type='MINIJOB',
                            max_hours_per_week=40.0, hourly_wage=15.00, minijob_monthly_cap=633.00, role='EMPLOYEE'):
    return CompanyEmployeeProfile.objects.create(
        user=user, company=company, location=location,
        contract_type=contract_type, max_hours_per_week=max_hours_per_week,
        hourly_wage=hourly_wage, minijob_monthly_cap=minijob_monthly_cap, role=role,
    )


def create_shift(employee, location, start_time=None, end_time=None,
                 break_minutes=30, status='DRAFT'):
    if start_time is None:
        start_time = datetime.now()
    if end_time is None:
        end_time = start_time + timedelta(hours=8)
    return Shift.objects.create(
        employee=employee, location=location,
        start_time=start_time, end_time=end_time,
        break_minutes=break_minutes, status=status,
    )


def create_time_entry(employee, clock_in=None, clock_out=None,
                      break_minutes=0, status='PENDING', shift=None):
    if clock_in is None:
        clock_in = datetime.now()
    return TimeEntry.objects.create(
        employee=employee, shift=shift,
        clock_in=clock_in, clock_out=clock_out,
        break_minutes=break_minutes, status=status,
    )


def create_task(assigned_to, created_by, title='Test Task', frequency='DAILY'):
    return Task.objects.create(
        title=title, assigned_to=assigned_to,
        created_by=created_by, frequency=frequency,
    )


def create_timesheet_entry(employee, week_start_date=None):
    if week_start_date is None:
        from datetime import date
        week_start_date = date.today()
    return TimesheetEntry.objects.create(
        employee=employee, week_start_date=week_start_date,
    )


def create_subscription(user, plan='FREE'):
    return Subscription.objects.create(user=user, plan=plan)


def setup_full_test_context():
    company_a = create_company(name='Company A')
    company_b = create_company(name='Company B')
    loc_a = create_location(company_a)
    loc_b = create_location(company_b)
    user_a = create_user(username='user_a')
    user_b = create_user(username='user_b')
    profile_a = create_employee_profile(user_a, company_a, loc_a, role='OWNER')
    profile_b = create_employee_profile(user_b, company_b, loc_b, role='OWNER')
    return {
        'company_a': company_a, 'company_b': company_b,
        'location_a': loc_a, 'location_b': loc_b,
        'user_a': user_a, 'user_b': user_b,
        'profile_a': profile_a, 'profile_b': profile_b,
    }


def create_kiosk_device(company, location, name='Test Kiosk', is_active=True):
    import secrets
    return KioskDevice.objects.create(
        company=company,
        location=location,
        name=name,
        device_token=secrets.token_hex(32),
        is_active=is_active,
    )


def create_pairing_code(company, location, created_by, expires_in_minutes=15):
    import secrets
    import string
    alphabet = string.ascii_uppercase + string.digits
    code = ''.join(secrets.choice(alphabet) for _ in range(6))
    return DevicePairingCode.objects.create(
        company=company,
        location=location,
        code=code,
        created_by=created_by,
        expires_at=timezone.now() + timedelta(minutes=expires_in_minutes),
    )


def setup_kiosk_test_context():
    ctx = setup_full_test_context()
    device = create_kiosk_device(ctx['company_a'], ctx['location_a'])
    ctx['device'] = device
    ctx['device_token'] = device.device_token
    ctx['employee_with_pin'] = ctx['profile_a']
    ctx['employee_with_pin'].set_pin('1234')
    ctx['employee_with_pin'].save(update_fields=['pin_hash', 'pin_lookup', 'pin_offline', 'pin_set_at'])
    return ctx


def setup_role_context():
    """Company A with two locations and one user per role, plus company B."""
    company_a = create_company(name='Role A')
    company_b = create_company(name='Role B')
    ctx = {
        'company_a': company_a, 'company_b': company_b,
        'a1': create_location(company_a, name='A1'),
        'a2': create_location(company_a, name='A2'),
        'b1': create_location(company_b, name='B1'),
    }
    for key, location, role in [
        ('owner', 'a1', 'OWNER'), ('sup', 'a1', 'SUPERVISOR'),
        ('emp1', 'a1', 'EMPLOYEE'), ('emp2', 'a2', 'EMPLOYEE'),
        ('owner_b', 'b1', 'OWNER'),
    ]:
        user = create_user(username=key, email=f'{key}@example.com')
        ctx[key] = create_employee_profile(user, ctx[location].company, ctx[location], role=role)
    return ctx


def api_client(user):
    from rest_framework.test import APIClient
    client = APIClient()
    client.force_authenticate(user=User.objects.get(pk=user.pk))
    return client
