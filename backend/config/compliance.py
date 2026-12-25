"""Figures set by German law. Amounts change on fixed dates: add the new line in advance, and
reports about earlier months keep the amount that applied then."""
from datetime import date
from decimal import Decimal

from django.utils import timezone

LAW = {
    'ARBZG_MAX_DAILY_HOURS': Decimal('10'),
    'ARBZG_MIN_REST_HOURS': Decimal('11'),
    'BREAK_TIER_1_THRESHOLD_HOURS': Decimal('6'),
    'BREAK_TIER_1_REQUIRED_MINUTES': 30,
    'BREAK_TIER_2_THRESHOLD_HOURS': Decimal('9'),
    'BREAK_TIER_2_REQUIRED_MINUTES': 45,
    # ArbZG § 4: only breaks of at least 15 minutes count.
    'BREAK_SEGMENT_MINUTES': 15,
}

# (valid from, EUR), oldest first.
MINIMUM_WAGE = [
    (date(2025, 1, 1), Decimal('12.82')),
    (date(2026, 1, 1), Decimal('13.90')),
    (date(2027, 1, 1), Decimal('14.60')),
]
MINIJOB_LIMIT = [
    (date(2025, 1, 1), Decimal('556.00')),
    (date(2026, 1, 1), Decimal('603.00')),
    (date(2027, 1, 1), Decimal('633.00')),
]


def _valid(table, on):
    on = on or timezone.localdate()
    return next((amount for start, amount in reversed(table) if start <= on), table[0][1])


def minimum_wage(on=None) -> Decimal:
    return _valid(MINIMUM_WAGE, on)


def minijob_limit(on=None) -> Decimal:
    """Monthly earnings limit."""
    return _valid(MINIJOB_LIMIT, on)
