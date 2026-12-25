"""Whether a company may still plan and manage, or only read, clock and export."""
from datetime import datetime, time, timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework.exceptions import APIException

from .models import Subscription
from .pricing import TRIAL_DAYS

READ_ONLY = ('Die Testphase ist beendet oder das Abo ist nicht aktiv: Shifteroo ist im Lesemodus. '
             'Stempeln und Datenexport funktionieren weiter. Ein Inhaber kann unter „Abo & Rechnung“ bestellen.')


class ReadOnly(APIException):
    status_code = 402
    default_detail = READ_ONLY
    default_code = 'read_only'


def live_mode() -> bool:
    return '_live_' in settings.STRIPE_SECRET_KEY


def billing_enabled() -> bool:
    """Orders are possible. With live keys only once the contract texts are published."""
    return bool(settings.STRIPE_SECRET_KEY and settings.STRIPE_WEBHOOK_SECRET
                and (settings.TERMS_VERSION or not live_mode()))


def paywall_enabled() -> bool:
    return bool(settings.PAYWALL_FROM and billing_enabled())


def trial_ends_at(company):
    """30 days from sign-up; for companies older than the paywall, 30 days from its start."""
    start = company.created_at
    if settings.PAYWALL_FROM:
        start = max(start, timezone.make_aware(datetime.combine(settings.PAYWALL_FROM, time.min)))
    return start + timedelta(days=TRIAL_DAYS)


def is_subscribed(company) -> bool:
    return Subscription.objects.filter(
        company=company, status__in=Subscription.LIVE_STATUSES, livemode=live_mode()).exists()


def is_read_only(company) -> bool:
    return paywall_enabled() and trial_ends_at(company) <= timezone.now() and not is_subscribed(company)
