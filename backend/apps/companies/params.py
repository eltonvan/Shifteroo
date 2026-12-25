from datetime import date

from rest_framework.exceptions import ValidationError


def parse_date_param(value, name):
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValidationError({name: 'Bitte ein Datum im Format JJJJ-MM-TT angeben.'})


MAX_RANGE_DAYS = 366


def check_range(start, end):
    """A report covers at most a year, so one request cannot read the whole history."""
    if end < start:
        raise ValidationError({'end_date': 'Das Enddatum liegt vor dem Startdatum.'})
    if (end - start).days > MAX_RANGE_DAYS:
        raise ValidationError({'end_date': f'Höchstens {MAX_RANGE_DAYS} Tage pro Abfrage.'})
    return start, end
