from decimal import Decimal
from django.conf import settings

STATUTORY_DEFAULTS = {
    "MINIJOB_MONTHLY_LIMIT_EUR": Decimal(getattr(settings, "MINIJOB_MONTHLY_LIMIT_EUR", "603.00")),
    "MINIMUM_WAGE_HOURLY_EUR": Decimal(getattr(settings, "MINIMUM_WAGE_HOURLY_EUR", "12.82")),
    "ARBZG_MAX_DAILY_HOURS": Decimal(getattr(settings, "ARBZG_MAX_DAILY_HOURS", "10.0")),
    "ARBZG_STANDARD_DAILY_HOURS": Decimal(getattr(settings, "ARBZG_STANDARD_DAILY_HOURS", "8.0")),
    "ARBZG_MIN_REST_HOURS": Decimal(getattr(settings, "ARBZG_MIN_REST_HOURS", "11.0")),
    "BREAK_TIER_1_THRESHOLD_HOURS": Decimal(getattr(settings, "BREAK_TIER_1_THRESHOLD_HOURS", "6.0")),
    "BREAK_TIER_1_REQUIRED_MINUTES": int(getattr(settings, "BREAK_TIER_1_REQUIRED_MINUTES", 30)),
    "BREAK_TIER_2_THRESHOLD_HOURS": Decimal(getattr(settings, "BREAK_TIER_2_THRESHOLD_HOURS", "9.0")),
    "BREAK_TIER_2_REQUIRED_MINUTES": int(getattr(settings, "BREAK_TIER_2_REQUIRED_MINUTES", 45)),
}


def get_compliance(key: str):
    return getattr(settings, key, STATUTORY_DEFAULTS.get(key))