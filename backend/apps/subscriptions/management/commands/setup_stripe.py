"""Creates what Shifteroo needs in the Stripe account of STRIPE_SECRET_KEY. Safe to repeat.

    python manage.py setup_stripe          # test key
    python manage.py setup_stripe --live   # required with a live key
"""
import stripe
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.subscriptions import pricing
from apps.subscriptions.access import live_mode
from apps.subscriptions.billing import COUPONS, PRICE_KEY, client

EVENTS = [
    'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
    'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted',
    'invoice.upcoming', 'invoice.paid', 'invoice.payment_failed',
]


class Command(BaseCommand):
    help = 'Creates product, price, tax rate, coupons, customer portal and webhook in Stripe.'

    def add_arguments(self, parser):
        parser.add_argument('--live', action='store_true', help='confirm that this is the live account')

    def handle(self, *args, live=False, **options):
        if not settings.STRIPE_SECRET_KEY:
            raise CommandError('STRIPE_SECRET_KEY is not set.')
        if live != live_mode():
            raise CommandError('This is a live key: repeat with --live.' if live_mode() else 'This is a test key: leave out --live.')
        try:
            self._setup(client())
        except stripe.StripeError as error:
            raise CommandError(f'Stripe: {error.user_message or error}') from error

    def _setup(self, api):
        for months, coupon_id in COUPONS.items():
            try:
                api.coupons.retrieve(coupon_id)
                self.stdout.write(f'coupon {coupon_id}: exists')
            except stripe.InvalidRequestError as error:
                if error.code != 'resource_missing':
                    raise
                api.coupons.create(params={
                    'id': coupon_id, 'name': 'Einführungspreis', 'percent_off': pricing.INTRO_PERCENT,
                    'duration': 'repeating', 'duration_in_months': months,
                })
                self.stdout.write(f'coupon {coupon_id}: created')

        if api.prices.list(params={'lookup_keys': [PRICE_KEY], 'active': True}).data:
            self.stdout.write(f'price {PRICE_KEY}: exists')
        else:
            tax_rate = api.tax_rates.create(params={
                'display_name': 'USt.', 'percentage': pricing.VAT_PERCENT, 'inclusive': False, 'country': 'DE'})
            portal = api.billing_portal.configurations.create(params={
                'default_return_url': f'{settings.PUBLIC_URL}/billing',
                'features': {
                    'customer_update': {'enabled': True, 'allowed_updates': ['name', 'email', 'address', 'tax_id']},
                    'invoice_history': {'enabled': True},
                    'payment_method_update': {'enabled': True},
                    'subscription_cancel': {'enabled': True, 'mode': 'at_period_end'},
                },
            })
            product = api.products.create(params={'name': 'Shifteroo', 'unit_label': 'Mitarbeiter'})
            api.prices.create(params={
                'product': product.id, 'currency': 'eur', 'recurring': {'interval': 'month'},
                'billing_scheme': 'tiered', 'tiers_mode': 'graduated', 'tax_behavior': 'exclusive',
                'tiers': [
                    {'up_to': pricing.VOLUME_FROM - 1, 'unit_amount': pricing.SEAT_CENTS},
                    {'up_to': 'inf', 'unit_amount': pricing.VOLUME_SEAT_CENTS},
                ],
                'lookup_key': PRICE_KEY, 'metadata': {'tax_rate': tax_rate.id, 'portal': portal.id},
            })
            self.stdout.write(f'price {PRICE_KEY}, tax rate and customer portal: created')

        url = f'{settings.PUBLIC_URL}/api/billing/webhook/'
        if not url.startswith('https://'):
            self.stdout.write(f'webhook: Stripe cannot reach this machine. Use: stripe listen --forward-to {url}')
        elif any(e.url == url for e in api.webhook_endpoints.list(params={'limit': 100}).data):
            self.stdout.write('webhook: exists (its secret is shown in the Stripe dashboard)')
        else:
            endpoint = api.webhook_endpoints.create(params={'url': url, 'enabled_events': EVENTS})
            self.stdout.write(f'webhook: created. Shown only now, put it into .env.production:\n'
                              f'STRIPE_WEBHOOK_SECRET={endpoint.secret}')
        self.stdout.write(self.style.SUCCESS('Done.'))
