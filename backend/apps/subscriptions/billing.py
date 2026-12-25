"""Everything that talks to Stripe.

Customers order and manage payment on Stripe's own pages; card and bank data never reach us.
Webhooks only say "look again": `sync` then fetches the current state, so late, repeated or
reordered events cannot do harm.
"""
import logging
from datetime import datetime, timedelta, timezone as tz

import stripe
from django.conf import settings
from django.core.mail import EmailMessage
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import APIException, ValidationError

from apps.companies.models import Company, CompanyEmployeeProfile

from . import pricing
from .access import live_mode, trial_ends_at
from .models import Subscription

logger = logging.getLogger(__name__)

# The prices are part of the key: after a price change `setup_stripe` creates a new Stripe price
# and existing subscriptions keep theirs.
PRICE_KEY = f'shifteroo_seat_month_{pricing.SEAT_CENTS}_{pricing.VOLUME_SEAT_CENTS}'
# A coupon counts months from the order, not from the first payment. See `_intro_coupon`.
COUPONS = {months: f'shifteroo-intro-{pricing.INTRO_PERCENT}-{months}m'
           for months in (pricing.INTRO_MONTHS, pricing.INTRO_MONTHS + 1)}
REMINDER_BEFORE = timedelta(weeks=7)  # promised: at least six weeks


class BillingUnavailable(APIException):
    status_code = 502
    default_detail = 'Der Zahlungsdienst ist gerade nicht erreichbar. Bitte versuchen Sie es später noch einmal.'


def client():
    # The timeout is short because a request blocks one of the few server threads.
    return stripe.StripeClient(settings.STRIPE_SECRET_KEY, max_network_retries=1,
                               http_client=stripe.RequestsClient(timeout=15)).v1


def _time(seconds):
    return datetime.fromtimestamp(seconds, tz.utc) if seconds else None


def active_seats(company) -> int:
    """Employee profiles that are not deactivated (AGB § 5), whatever their role."""
    return CompanyEmployeeProfile.objects.filter(company=company, user__is_active=True).count()


def billed_seats(company) -> int:
    return max(active_seats(company), pricing.MIN_SEATS)


def _locked_record(company) -> Subscription:
    """The company's record, locked until the transaction ends. Ids of the other Stripe mode are dropped."""
    Subscription.objects.get_or_create(company=company, defaults={'livemode': live_mode()})
    record = Subscription.objects.select_for_update().get(company=company)
    if record.livemode != live_mode():
        record.livemode = live_mode()
        record.stripe_customer_id = record.stripe_subscription_id = record.status = ''
        record.seats = 0
        record.current_period_end = record.cancel_at = None
        record.intro_ends_at = record.intro_reminder_sent_at = None
        record.save()
    return record


def intro_available(record) -> bool:
    """Only for companies that never had a subscription and order in time."""
    ordered_before = (record is not None and record.livemode == live_mode() and record.stripe_subscription_id
                      and record.status not in ('incomplete', 'incomplete_expired'))  # these never paid
    return not ordered_before and timezone.localdate() <= pricing.INTRO_ORDER_UNTIL


# --- reading from Stripe ---------------------------------------------------------------

def _fetch(record):
    """The subscription that counts: a running one, else the newest."""
    found = client().subscriptions.list(params={
        'customer': record.stripe_customer_id, 'status': 'all', 'limit': 20, 'expand': ['data.discounts'],
    }).to_dict()['data']
    running = [s for s in found if s['status'] in Subscription.LIVE_STATUSES]
    if len(running) > 1:
        logger.error('Company %s has %s running Stripe subscriptions', record.company_id, len(running))
    return max(running or found, key=lambda s: s['created'], default=None)


def _apply(record, data):
    item = data['items']['data'][0]
    period_end = _time(item.get('current_period_end'))
    record.stripe_subscription_id = data['id']
    record.status = data['status']
    record.seats = item.get('quantity') or 0
    record.current_period_end = period_end
    record.cancel_at = _time(data.get('cancel_at')) or (period_end if data.get('cancel_at_period_end') else None)
    ends = [d['end'] for d in data.get('discounts') or [] if isinstance(d, dict) and d.get('end')]
    if ends:
        record.intro_ends_at = _time(max(ends))
    record.save()


def _push_seats(record, data):
    """Bills the current head count from the next invoice on; nothing is charged or refunded in between."""
    seats, item = billed_seats(record.company), data['items']['data'][0]
    if data['status'] in Subscription.LIVE_STATUSES and item.get('quantity') != seats:
        client().subscriptions.update(data['id'], params={
            'items': [{'id': item['id'], 'quantity': seats}], 'proration_behavior': 'none',
        })
        record.seats = seats
        record.save(update_fields=['seats', 'updated_at'])


def sync(company, push_seats=False) -> Subscription:
    """Copies the state from Stripe. Locked, so that an older answer cannot overwrite a newer one."""
    with transaction.atomic():
        record = _locked_record(company)
        if record.stripe_customer_id:
            data = _fetch(record)
            if data:
                _apply(record, data)
                if push_seats:
                    _push_seats(record, data)
    return record


def handle_event(event):
    """`event` has a verified signature."""
    kind, data = event['type'], event['data']['object']
    if not kind.startswith(('checkout.session.', 'customer.subscription.', 'invoice.')):
        return
    company = Company.objects.filter(
        subscription__stripe_customer_id=data.get('customer') or '-', subscription__livemode=live_mode()).first()
    if company:
        sync(company, push_seats=kind == 'invoice.upcoming')


# --- ordering and managing ------------------------------------------------------------

def _price():
    found = client().prices.list(params={'lookup_keys': [PRICE_KEY], 'active': True}).to_dict()['data']
    if not found or 'tax_rate' not in (found[0].get('metadata') or {}):
        logger.error('Stripe has no price %s: run manage.py setup_stripe', PRICE_KEY)
        raise BillingUnavailable()
    return found[0]


def _intro_coupon(trial_end, now):
    """Half price for the first 12 *paid* months.

    Stripe counts a coupon's months from the order. With 27 or fewer free days left the 12 monthly
    payments fall into 12 months. With more, the twelfth can fall just outside: then 13 months,
    in the customer's favour.
    """
    long_trial = trial_end is not None and trial_end - now > timedelta(days=27)
    return COUPONS[pricing.INTRO_MONTHS + (1 if long_trial else 0)]


def _ensure_customer(company, owner):
    # Its own transaction: if a later step fails, the customer is kept instead of created again.
    with transaction.atomic():
        record = _locked_record(company)
        if not record.stripe_customer_id:
            record.stripe_customer_id = client().customers.create(params={
                'name': company.name, **({'email': owner.email} if owner.email else {}),
                'preferred_locales': ['de'], 'metadata': {'company_id': str(company.pk)},
            }).id
            record.save()


def checkout_url(company, owner) -> str:
    try:
        _ensure_customer(company, owner)
        # What Stripe knows counts: a missed webhook must not lead to a second subscription.
        sync(company)
        with transaction.atomic():
            record = _locked_record(company)
            if record.status in Subscription.LIVE_STATUSES:
                raise ValidationError({'detail': 'Es besteht bereits ein Abo.'})
            api, price = client(), _price()
            # Only one order page can be open at a time.
            for session in api.checkout.sessions.list(params={
                    'customer': record.stripe_customer_id, 'status': 'open', 'limit': 20}).data:
                api.checkout.sessions.expire(session.id)

            now, trial_end = timezone.now(), trial_ends_at(company)
            subscription = {
                'default_tax_rates': [price['metadata']['tax_rate']], 'metadata': {'company_id': str(company.pk)},
            }
            if trial_end > now:
                # Stripe wants at least 48 hours; the few extra hours are free for the customer.
                trial_end = max(trial_end, now + timedelta(hours=49))
                subscription['trial_end'] = int(trial_end.timestamp())
            else:
                trial_end = None
            params = {
                'mode': 'subscription', 'customer': record.stripe_customer_id,
                'line_items': [{'price': price['id'], 'quantity': billed_seats(company)}],
                'subscription_data': subscription, 'payment_method_collection': 'always',
                'billing_address_collection': 'required', 'tax_id_collection': {'enabled': True},
                'customer_update': {'name': 'auto', 'address': 'auto'}, 'locale': 'de',
                'success_url': f'{settings.PUBLIC_URL}/billing?order=done',
                'cancel_url': f'{settings.PUBLIC_URL}/billing',
            }
            if intro_available(record):
                params['discounts'] = [{'coupon': _intro_coupon(trial_end, now)}]
            return api.checkout.sessions.create(params=params).url
    except stripe.StripeError as error:
        logger.exception('Stripe checkout failed for company %s', company.pk)
        raise BillingUnavailable() from error


def portal_url(company) -> str:
    record = Subscription.objects.filter(company=company, livemode=live_mode()).first()
    if not record or not record.stripe_customer_id:
        raise ValidationError({'detail': 'Es gibt noch kein Abo.'})
    try:
        configuration = _price()['metadata'].get('portal')
        return client().billing_portal.sessions.create(params={
            'customer': record.stripe_customer_id, 'return_url': f'{settings.PUBLIC_URL}/billing', 'locale': 'de',
            **({'configuration': configuration} if configuration else {}),
        }).url
    except stripe.StripeError as error:
        logger.exception('Stripe portal failed for company %s', company.pk)
        raise BillingUnavailable() from error


# --- reminder before the introductory price ends --------------------------------------

def _euro(cents):
    return f'{cents / 100:.2f}'.replace('.', ',') + ' €'


def remind_of_regular_price(record) -> bool:
    """Mails the owners once, at least six weeks before the regular price starts (AGB § 5)."""
    now = timezone.now()
    due = (record.status in Subscription.LIVE_STATUSES and not record.cancel_at and not record.intro_reminder_sent_at
           and record.intro_ends_at and now < record.intro_ends_at <= now + REMINDER_BEFORE)
    if not due:
        return False
    owners = CompanyEmployeeProfile.objects.filter(
        company=record.company, role='OWNER', user__is_active=True).exclude(user__email='')
    recipients = list(owners.values_list('user__email', flat=True))
    if not recipients:
        logger.error('Company %s has no owner to remind of the regular price', record.company_id)
        return False
    seats = billed_seats(record.company)
    for address in recipients:
        EmailMessage(
            subject='Ihr Einführungspreis bei Shifteroo endet bald',
            body=(
                'Guten Tag,\n\n'
                f'der Einführungspreis für „{record.company.name}“ gilt noch bis zum '
                f'{timezone.localtime(record.intro_ends_at):%d.%m.%Y}. Für Abrechnungen danach gilt der reguläre Preis, '
                'wie bei der Bestellung angegeben.\n\n'
                f'Bei derzeit {seats} berechneten Mitarbeitern:\n'
                f'  bisher:  {_euro(pricing.monthly_cents(seats, intro=True))} im Monat\n'
                f'  danach:  {_euro(pricing.monthly_cents(seats))} im Monat\n'
                f'(zuzüglich {pricing.VAT_PERCENT} % Umsatzsteuer)\n\n'
                'Sie müssen nichts tun. Sie können monatlich kündigen:\n'
                f'{settings.PUBLIC_URL}/billing\n\n'
                'Shifteroo\n'
            ),
            to=[address],
        ).send()
    record.intro_reminder_sent_at = now
    record.save(update_fields=['intro_reminder_sent_at', 'updated_at'])
    return True
