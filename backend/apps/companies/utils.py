from datetime import datetime


def validate_shift_compliance(start_time: datetime, end_time: datetime, break_minutes: int) -> dict:
    shift_duration = (end_time - start_time).total_seconds() / 3600
    issues = []
    if shift_duration > 9 and break_minutes < 45:
        issues.append("Shifts longer than 9 hours must have at least 45 minutes break")
    elif shift_duration >= 6 and break_minutes < 30:
        issues.append("Shifts between 6-9 hours must have at least 30 minutes break")
    if shift_duration > 10:
        issues.append("Daily working time exceeds 10 hours limit")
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
