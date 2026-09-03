from datetime import datetime

from .models import CompanyEmployeeProfile, pin_lookup_hash


def get_user_company(request):
    profile = getattr(request.user, 'company_employeeprofile', None)
    return profile.company if profile else None


def find_employee_by_pin(company, pin):
    lookup = pin_lookup_hash(company.id, pin)
    employee = CompanyEmployeeProfile.objects.filter(
        company=company,
        pin_lookup=lookup,
    ).exclude(pin_hash='').select_related('user').first()
    if employee and employee.check_pin(pin):
        return employee
    return None


def validate_shift_compliance(start_time: datetime, end_time: datetime, break_minutes: int) -> dict:
    shift_duration = (end_time - start_time).total_seconds() / 3600
    issues = []
    if shift_duration > 9 and break_minutes < 45:
        issues.append("Bei mehr als 9 Stunden Arbeitszeit sind mindestens 45 Minuten Pause erforderlich")
    elif shift_duration >= 6 and break_minutes < 30:
        issues.append("Bei 6-9 Stunden Arbeitszeit sind mindestens 30 Minuten Pause erforderlich")
    if shift_duration > 10:
        issues.append("Tagliche Arbeitszeit uber 10 Stunden uberschreitet Grenzwert")
    if issues:
        return {'status': 'non_compliant', 'issues': issues}
    return {'status': 'compliant'}


def is_valid_clock_out(clock_in: datetime, clock_out: datetime, profile) -> bool:
    duration = (clock_out - clock_in).total_seconds() / 3600
    if duration > 10:
        return False
    if profile.max_hours_per_week and duration > profile.max_hours_per_week:
        return False
    return True
