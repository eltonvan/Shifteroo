from datetime import date

from rest_framework.exceptions import ValidationError


def parse_date_param(value, name):
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValidationError({name: 'Expected a date as YYYY-MM-DD.'})
