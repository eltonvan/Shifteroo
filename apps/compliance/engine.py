from django.utils import timezone
from datetime import timedelta, datetime
import logging

logger = logging.getLogger(__name__)

def validate_break_requirements(shift_start, shift_end, break_minutes):
    """
    Validate break requirements based on ArbZG §4
    """
    shift_duration = (shift_end - shift_start).total_seconds() / 3600  # in hours
    
    if shift_duration > 9:
        required_break = 45  # minutes
        if break_minutes < required_break:
            raise ValueError(f"Break requirement not met. Shift duration {shift_duration:.1f} hours requires minimum {required_break} minutes break, got {break_minutes} minutes")
    elif shift_duration >= 6:
        required_break = 30  # minutes
        if break_minutes < required_break:
            raise ValueError(f"Break requirement not met. Shift duration {shift_duration:.1f} hours requires minimum {required_break} minutes break, got {break_minutes} minutes")

def validate_rest_period(previous_shift_end, current_shift_start):
    """
    Validate minimum rest period based on ArbZG §5
    """
    rest_period = (current_shift_start - previous_shift_end).total_seconds() / 3600  # in hours
    
    if rest_period < 11:
        raise ValueError(f"Rest period requirement not met. Minimum 11 hours required between shifts, got {rest_period:.1f} hours")

def validate_daily_working_hours(time_entries):
    """
    Validate daily working hours based on ArbZG §3
    """
    # Group time entries by date
    daily_totals = {}
    
    for entry in time_entries:
        date_key = entry.clock_in.date()
        if date_key not in daily_totals:
            daily_totals[date_key] = 0
        
        if entry.clock_out:
            hours_worked = (entry.clock_out - entry.clock_in).total_seconds() / 3600
            daily_totals[date_key] += hours_worked
    
    # Check each day's total
    for date, total_hours in daily_totals.items():
        if total_hours > 10:
            raise ValueError(f"Daily working hours limit exceeded. {date}: {total_hours:.1f} hours worked (max 10 allowed)")

def validate_minijob_compliance(employee_profile, time_entries):
    """
    Validate minijob compliance based on monthly earnings
    """
    if employee_profile.contract_type != 'MINIJOB':
        return True
    
    # Calculate total monthly earnings
    total_earnings = 0
    current_month = timezone.now().month
    
    for entry in time_entries:
        if entry.clock_out and entry.clock_in.month == current_month:
            hours_worked = (entry.clock_out - entry.clock_in).total_seconds() / 3600
            daily_wage = employee_profile.hourly_wage * hours_worked if employee_profile.hourly_wage else 0
            total_earnings += daily_wage
    
    # Check against minijob monthly cap
    if total_earnings > employee_profile.minijob_monthly_cap:
        raise ValueError(f"Minijob earnings cap exceeded. Monthly earnings: {total_earnings:.2f} (max allowed: {employee_profile.minijob_monthly_cap})")

def generate_compliance_report(time_entries, employee_profile):
    """
    Generate compliance report for given time entries
    """
    try:
        # Validate daily working hours
        validate_daily_working_hours(time_entries)
        
        # Check max 10 hours per day
        
        # Validate minijob compliance
        validate_minijob_compliance(employee_profile, time_entries)
        
        return {
            'status': 'compliant',
            'message': 'All ArbZG requirements met'
        }
    except ValueError as e:
        return {
            'status': 'non-compliant',
            'error': str(e)
        }

def validate_shift_compliance(shift_start, shift_end, break_minutes, previous_shift_end=None):
    """
    Validate a single shift for compliance
    """
    try:
        # Check break requirements
        if break_minutes is not None:
            validate_break_requirements(shift_start, shift_end, break_minutes)
        
        # Check rest period if there was a previous shift
        if previous_shift_end:
            validate_rest_period(previous_shift_end, shift_start)
        
        return {
            'status': 'compliant',
            'message': 'Shift complies with ArbZG requirements'
        }
    except ValueError as e:
        return {
            'status': 'non-compliant',
            'error': str(e)
        }

def is_valid_clock_out(clock_in, clock_out, employee_profile):
    """
    Validate that a clock out time is valid according to ArbZG rules.
    """
    # Check if shift duration exceeds 10 hours
    shift_duration = (clock_out - clock_in).total_seconds() / 3600
    
    if shift_duration > 10:
        raise ValueError("Shift duration exceeds maximum allowed 10 hours")
    
    # Check if employee has proper employment contract
    if not employee_profile:
        raise ValueError("Employee profile required for validation")