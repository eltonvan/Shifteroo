from .models import CompanyEmployeeProfile, offline_pin_verifier, pin_lookup_hash


def find_employee_by_pin(company, pin, location=None):
    """The person with this PIN; with `location`, only those who work there."""
    lookup = pin_lookup_hash(company.id, pin)
    people = CompanyEmployeeProfile.objects.filter(
        company=company,
        pin_lookup=lookup,
        user__is_active=True,
    )
    if location is not None:
        people = people.filter(location=location)
    employee = people.exclude(pin_hash='').select_related('user').first()
    if employee and employee.check_pin(pin):
        if not employee.pin_offline:  # PINs set before offline mode existed
            employee.pin_offline = offline_pin_verifier(company.id, pin)
            employee.save(update_fields=['pin_offline'])
        return employee
    return None
