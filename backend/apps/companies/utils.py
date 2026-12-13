from datetime import datetime
from decimal import Decimal
from config.compliance import STATUTORY_DEFAULTS

from .models import CompanyEmployeeProfile, offline_pin_verifier, pin_lookup_hash


def get_user_company(request):
    profile = getattr(request.user, 'company_employeeprofile', None)
    return profile.company if profile else None


def find_employee_by_pin(company, pin):
    lookup = pin_lookup_hash(company.id, pin)
    employee = CompanyEmployeeProfile.objects.filter(
        company=company,
        pin_lookup=lookup,
        user__is_active=True,
    ).exclude(pin_hash='').select_related('user').first()
    if employee and employee.check_pin(pin):
        if not employee.pin_offline:  # PINs set before offline mode existed
            employee.pin_offline = offline_pin_verifier(company.id, pin)
            employee.save(update_fields=['pin_offline'])
        return employee
    return None


def validate_shift_compliance(start_time: datetime, end_time: datetime, break_minutes: int) -> dict:
    shift_duration = Decimal(str((end_time - start_time).total_seconds() / 3600))
    issues = []

    tier2_threshold = STATUTORY_DEFAULTS['BREAK_TIER_2_THRESHOLD_HOURS']
    tier2_min = STATUTORY_DEFAULTS['BREAK_TIER_2_REQUIRED_MINUTES']
    tier1_threshold = STATUTORY_DEFAULTS['BREAK_TIER_1_THRESHOLD_HOURS']
    tier1_min = STATUTORY_DEFAULTS['BREAK_TIER_1_REQUIRED_MINUTES']
    max_daily = STATUTORY_DEFAULTS['ARBZG_MAX_DAILY_HOURS']

    if shift_duration > tier2_threshold and break_minutes < tier2_min:
        issues.append(
            f"Bei mehr als {tier2_threshold} Stunden Arbeitszeit sind mindestens "
            f"{tier2_min} Minuten Pause erforderlich"
        )
    elif shift_duration >= tier1_threshold and break_minutes < tier1_min:
        issues.append(
            f"Bei {tier1_threshold}-{tier2_threshold} Stunden Arbeitszeit sind mindestens "
            f"{tier1_min} Minuten Pause erforderlich"
        )
    if shift_duration > max_daily:
        issues.append(
            f"Tagliche Arbeitszeit uber {max_daily} Stunden uberschreitet Grenzwert"
        )
    if issues:
        return {'status': 'non_compliant', 'issues': issues}
    return {'status': 'compliant'}


def is_valid_clock_out(clock_in: datetime, clock_out: datetime, profile) -> bool:
    duration = (clock_out - clock_in).total_seconds() / 3600
    if Decimal(str(duration)) > STATUTORY_DEFAULTS['ARBZG_MAX_DAILY_HOURS']:
        return False
    if profile.max_hours_per_week and duration > profile.max_hours_per_week:
        return False
    return True
