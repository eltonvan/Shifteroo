from datetime import datetime, timedelta
from django.utils import timezone
from .models import EmployeeProfile

def validate_shift_compliance(shift_start, shift_end, break_minutes, previous_shift_end=None):
    """
    Validate shift compliance based on labor laws.
    """
    # Convert to timezone-aware datetime if needed
    if not shift_start.tzinfo:
        shift_start = timezone.make_aware(shift_start)
    if not shift_end.tzinfo:
        shift_end = timezone.make_aware(shift_end)
        
    if previous_shift_end and not previous_shift_end.tzinfo:
        previous_shift_end = timezone.make_aware(previous_shift_end)
    
    # Calculate shift duration
    shift_duration = shift_end - shift_start
    
    # Check for valid duration (e.g., no more than 12 hours)
    max_shift_hours = 12
    if shift_duration.total_seconds() > max_shift_hours * 3600:
        return {
            'status': 'non-compliant',
            'error': f'Shift longer than {max_shift_hours} hours'
        }
    
    # Check that there is at least 11 hours of rest between shifts
    if previous_shift_end:
        time_between_shifts = shift_start - previous_shift_end
        min_rest_hours = 11
        if time_between_shifts.total_seconds() < min_rest_hours * 3600:
            return {
                'status': 'non-compliant',
                'error': f'Less than {min_rest_hours} hours between shifts'
            }
    
    # Check for break requirements (minimum 30 minutes for > 4.5 hours)
    if shift_duration.total_seconds() > 4.5 * 3600:
        if break_minutes < 30:
            return {
                'status': 'non-compliant',
                'error': 'Shift longer than 4.5 hours requires minimum 30 minutes break'
            }
    
    return {'status': 'compliant'}

def is_valid_clock_out(clock_in, clock_out, employee):
    """
    Check if the clock-out time is valid.
    """
    # Ensure times are timezone-aware
    if not clock_in.tzinfo:
        clock_in = timezone.make_aware(clock_in)
    if not clock_out.tzinfo:
        clock_out = timezone.make_aware(clock_out)

    # Clock out must be after clock in
    if clock_out <= clock_in:
        raise ValueError("Clock-out time must be after clock-in time")

    # Check shift duration (e.g., max 12 hours)
    max_shift_duration = timedelta(hours=12)
    if clock_out - clock_in > max_shift_duration:
        raise ValueError("Shift longer than maximum allowed duration")

def generate_compliance_report(time_entries, employee_profile):
    """
    Generate a compliance report for time entries.
    """
    total_hours_worked = 0
    hours_exceeding_minijob_cap = 0
    shift_count = len(time_entries)
    
    # This would be more complex in a real implementation
    # For now, we return a simplified view
    
    return {
        'total_hours_worked': total_hours_worked,
        'hours_exceeding_minijob_cap': hours_exceeding_minijob_cap,
        'shift_count': shift_count,
        'compliance_status': 'compliant'
    }