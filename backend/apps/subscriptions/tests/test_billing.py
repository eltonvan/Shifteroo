import hashlib
import hmac
import json
import time
import uuid
from datetime import date, timedelta
from io import StringIO
from unittest.mock import MagicMock, patch

import stripe
from django.core import mail
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.companies.models import Company, DevicePairingCode, TimeEntry
from apps.companies.tests.factory import api_client, create_kiosk_device, setup_role_context
from apps.subscriptions import billing, pricing
from apps.subscriptions.access import billing_enabled, is_read_only, trial_ends_at
from apps.subscriptions.models import Subscription

SECRET = 'whsec_test'
TEST_MODE = dict(STRIPE_SECRET_KEY='sk_test_x', STRIPE_WEBHOOK_SECRET=SECRET, TERMS_VERSION='', PAYWALL_FROM=None,
                 PUBLIC_URL='https://shop.test')
PAYWALL = {**TEST_MODE, 'PAYWALL_FROM': date(2020, 1, 1)}


def obj(**values):
    return stripe.StripeObject.construct_from(values, 'sk_test_x')


def listing(*items):
    return obj(object='list', data=list(items))


def stripe_subscription(status='active', quantity=5, created=1, **extra):
    end = int((timezone.now() + timedelta(days=20)).timestamp())
    return {'id': f'sub_{created}', 'status': status, 'created': created, 'cancel_at': None,
            'cancel_at_period_end': False, 'discounts': [],
            'items': {'object': 'list', 'data': [{'id': 'si_1', 'quantity': quantity, 'current_period_end': end}]},
            **extra}


class PricingTests(SimpleTestCase):
    def test_published_examples(self):
        # The numbers in the price list and on the landing page.
        for seats, regular, intro in [(3, 1950, 975), (5, 1950, 975), (10, 3900, 1950), (24, 9360, 4680),
                                      (25, 9680, 4840), (30, 11280, 5640), (50, 17680, 8840)]:
            self.assertEqual(pricing.monthly_cents(seats), regular, seats)
            self.assertEqual(pricing.monthly_cents(seats, intro=True), intro, seats)


class BillingTestCase(TestCase):
    def setUp(self):
        self.ctx = setup_role_context()
        self.company = self.ctx['company_a']
        self.owner = api_client(self.ctx['owner'])
        self.api = MagicMock()
        self.api.prices.list.return_value = listing(
            {'id': 'price_1', 'metadata': {'tax_rate': 'txr_1', 'portal': 'bpc_1'}})
        self.api.customers.create.return_value = obj(id='cus_1')
        self.api.subscriptions.list.return_value = listing()
        self.api.checkout.sessions.list.return_value = listing()
        self.api.checkout.sessions.create.return_value = obj(url='https://checkout.stripe.com/x')
        self.api.billing_portal.sessions.create.return_value = obj(url='https://billing.stripe.com/x')
        patcher = patch('apps.subscriptions.billing.client', return_value=self.api)
        patcher.start()
        self.addCleanup(patcher.stop)

    def signed_up(self, days_ago):
        Company.objects.filter(pk=self.company.pk).update(created_at=timezone.now() - timedelta(days=days_ago))
        self.company.refresh_from_db()

    def record(self, **values):
        return Subscription.objects.create(company=self.company, **{'stripe_customer_id': 'cus_1', **values})

    def ordered(self):
        return self.api.checkout.sessions.create.call_args.kwargs['params']


@override_settings(**TEST_MODE)
class CheckoutTests(BillingTestCase):
    def order(self, **data):
        return self.owner.post('/api/billing/checkout/', data, format='json')

    def test_only_owners_reach_billing(self):
        for who in ('sup', 'emp1'):
            client = api_client(self.ctx[who])
            self.assertEqual(client.get('/api/billing/').status_code, 403)
            self.assertEqual(client.post('/api/billing/checkout/').status_code, 403)
            self.assertEqual(client.post('/api/billing/portal/').status_code, 403)
        self.assertEqual(APIClient().get('/api/billing/').status_code, 401)

    def test_order_after_the_trial(self):
        self.signed_up(60)
        response = self.order()
        self.assertEqual(response.data, {'url': 'https://checkout.stripe.com/x'})
        params = self.ordered()
        self.assertEqual(params['line_items'], [{'price': 'price_1', 'quantity': 5}])  # four people, five billed
        self.assertEqual(params['discounts'], [{'coupon': 'shifteroo-intro-50-12m'}])
        self.assertEqual(params['subscription_data']['default_tax_rates'], ['txr_1'])
        self.assertNotIn('trial_end', params['subscription_data'])
        self.assertNotIn('payment_method_types', params)  # refused by the current Stripe API
        self.assertEqual(self.company.subscription.stripe_customer_id, 'cus_1')

    def test_order_during_the_trial_keeps_the_free_days(self):
        self.signed_up(10)
        self.order()
        self.assertEqual(self.ordered()['subscription_data']['trial_end'], int(trial_ends_at(self.company).timestamp()))
        self.assertEqual(self.ordered()['discounts'], [{'coupon': 'shifteroo-intro-50-12m'}])

    def test_order_on_the_first_day_still_gets_twelve_paid_months_for_half(self):
        self.order()
        self.assertEqual(self.ordered()['discounts'], [{'coupon': 'shifteroo-intro-50-13m'}])

    def test_order_on_the_last_trial_day_respects_stripes_minimum(self):
        self.signed_up(29.5)
        self.order()
        self.assertGreater(self.ordered()['subscription_data']['trial_end'], time.time() + 48 * 3600)

    def test_no_introductory_price_for_returning_customers(self):
        self.record(stripe_subscription_id='sub_1', status='canceled')
        self.order()
        self.assertNotIn('discounts', self.ordered())

    def test_no_introductory_price_after_the_deadline(self):
        with patch('apps.subscriptions.billing.timezone.localdate', return_value=date(2028, 1, 1)):
            self.order()
        self.assertNotIn('discounts', self.ordered())

    def test_a_failed_first_payment_does_not_cost_the_introductory_price(self):
        self.record(stripe_subscription_id='sub_1', status='incomplete_expired')
        self.order()
        self.assertIn('discounts', self.ordered())

    def test_no_second_subscription_even_if_the_webhook_was_missed(self):
        self.record()
        self.api.subscriptions.list.return_value = listing(stripe_subscription())
        self.assertEqual(self.order().status_code, 400)
        self.api.checkout.sessions.create.assert_not_called()

    def test_older_order_pages_are_closed(self):
        self.api.checkout.sessions.list.return_value = listing({'id': 'cs_old'})
        self.order()
        self.api.checkout.sessions.expire.assert_called_once_with('cs_old')

    def test_stripe_down_keeps_the_customer_for_the_next_try(self):
        self.api.checkout.sessions.create.side_effect = stripe.APIConnectionError('down')
        self.assertEqual(self.order().status_code, 502)
        self.api.checkout.sessions.create.side_effect = None
        self.assertEqual(self.order().status_code, 200)
        self.api.customers.create.assert_called_once()

    @override_settings(TERMS_VERSION='2027-01')
    def test_order_needs_the_published_terms(self):
        self.assertTrue(self.owner.get('/api/billing/').data['terms_required'])
        self.assertEqual(self.order().status_code, 400)
        self.assertEqual(self.order(accept_terms=True).status_code, 200)
        self.assertFalse(self.owner.get('/api/billing/').data['terms_required'])

    def test_portal(self):
        self.assertEqual(self.owner.post('/api/billing/portal/').status_code, 400)
        self.record()
        self.assertEqual(self.owner.post('/api/billing/portal/').data['url'], 'https://billing.stripe.com/x')
        self.assertEqual(self.api.billing_portal.sessions.create.call_args.kwargs['params']['customer'], 'cus_1')

    @override_settings(STRIPE_SECRET_KEY='')
    def test_off_without_keys(self):
        self.assertEqual(self.order().status_code, 404)
        self.assertFalse(self.owner.get('/api/billing/').data['enabled'])

    def test_live_orders_only_with_published_terms(self):
        with override_settings(STRIPE_SECRET_KEY='sk_live_x'):
            self.assertFalse(billing_enabled())
            with override_settings(TERMS_VERSION='2027-01'):
                self.assertTrue(billing_enabled())
                self.assertTrue(APIClient().get('/api/auth/config/').data['billing_live'])
        self.assertFalse(APIClient().get('/api/auth/config/').data['billing_live'])

    def test_status_names_both_prices(self):
        data = self.owner.get('/api/billing/').data
        self.assertEqual((data['active_employees'], data['billed_employees']), (4, 5))
        self.assertEqual((data['intro_monthly_cents'], data['regular_monthly_cents']), (975, 1950))
        self.assertTrue(data['intro'])


@override_settings(**TEST_MODE)
class WebhookTests(BillingTestCase):
    def send(self, kind='customer.subscription.updated', customer='cus_1', secret=SECRET, age=0):
        body = json.dumps({'id': 'evt_1', 'object': 'event', 'type': kind,
                           'data': {'object': {'id': 'x', 'object': 'thing', 'customer': customer}}})
        stamp = int(time.time()) - age
        signature = hmac.new(secret.encode(), f'{stamp}.{body}'.encode(), hashlib.sha256).hexdigest()
        return APIClient().post('/api/billing/webhook/', body, content_type='application/json',
                                headers={'Stripe-Signature': f't={stamp},v1={signature}'})

    def test_forged_and_replayed_events_are_refused(self):
        self.record()
        self.assertEqual(self.send(secret='whsec_wrong').status_code, 400)
        self.assertEqual(self.send(age=3600).status_code, 400)
        self.assertEqual(APIClient().post('/api/billing/webhook/', {}, format='json').status_code, 400)
        self.api.subscriptions.list.assert_not_called()

    def test_event_copies_the_current_state(self):
        record = self.record()
        intro_end = int((timezone.now() + timedelta(days=300)).timestamp())
        self.api.subscriptions.list.return_value = listing(
            stripe_subscription(quantity=7, discounts=[{'id': 'di_1', 'end': intro_end}]))
        for _ in range(2):  # repeated delivery is harmless
            self.assertEqual(self.send().status_code, 200)
        record.refresh_from_db()
        self.assertEqual((record.status, record.seats, record.stripe_subscription_id), ('active', 7, 'sub_1'))
        self.assertEqual(int(record.intro_ends_at.timestamp()), intro_end)
        self.assertTrue(self.owner.get('/api/billing/').data['intro'])

    def test_a_running_subscription_wins_over_a_newer_dead_one(self):
        record = self.record()
        self.api.subscriptions.list.return_value = listing(
            stripe_subscription(created=1), stripe_subscription('incomplete_expired', created=2))
        self.send()
        record.refresh_from_db()
        self.assertEqual(record.status, 'active')

    def test_cancellation_at_period_end_is_shown(self):
        record = self.record()
        self.api.subscriptions.list.return_value = listing(stripe_subscription(cancel_at_period_end=True))
        self.send()
        record.refresh_from_db()
        self.assertEqual(record.cancel_at, record.current_period_end)

    def test_unknown_customers_and_events_are_ignored(self):
        self.record()
        self.assertEqual(self.send(customer='cus_other').status_code, 200)
        self.assertEqual(self.send(customer=None).status_code, 200)
        self.assertEqual(self.send(kind='payout.paid').status_code, 200)
        self.api.subscriptions.list.assert_not_called()

    def test_stripe_repeats_an_event_that_could_not_be_handled(self):
        self.record()
        self.api.subscriptions.list.side_effect = stripe.APIConnectionError('down')
        self.assertEqual(self.send().status_code, 503)

    def test_head_count_is_reported_before_an_invoice(self):
        self.record()
        self.api.subscriptions.list.return_value = listing(stripe_subscription(quantity=9))
        self.send()
        self.api.subscriptions.update.assert_not_called()
        self.send(kind='invoice.upcoming')
        self.api.subscriptions.update.assert_called_once_with('sub_1', params={
            'items': [{'id': 'si_1', 'quantity': 5}], 'proration_behavior': 'none'})


@override_settings(**PAYWALL)
class ReadOnlyTests(BillingTestCase):
    def setUp(self):
        super().setUp()
        self.signed_up(31)

    def rename(self):
        return self.owner.patch(f"/api/locations/{self.ctx['a1'].pk}/", {'name': 'Neu'}, format='json')

    def test_changes_are_refused_and_reading_works(self):
        response = self.rename()
        self.assertEqual(response.status_code, 402)
        self.assertIn('Lesemodus', response.data['detail'])
        self.assertEqual(self.owner.patch(f'/api/companies/{self.company.pk}/', {'name': 'N'}, format='json').status_code, 402)
        for url in ('/api/locations/', '/api/employees/', '/api/shifts/', '/api/timeentries/', '/api/export/full/',
                    '/api/reports/timesheet-export/?period=this_month', '/api/billing/'):
            self.assertEqual(self.owner.get(url).status_code, 200, url)
        self.assertTrue(self.owner.get('/api/billing/').data['read_only'])

    def test_clocking_keeps_working(self):
        device = create_kiosk_device(self.company, self.ctx['a1'])
        self.ctx['emp1'].set_pin('482915')
        self.ctx['emp1'].save()
        kiosk = APIClient(headers={'X-Device-Token': device.device_token})
        self.assertEqual(kiosk.get('/api/kiosk/roster/').status_code, 200)
        punch = {'client_id': str(uuid.uuid4()), 'action': 'IN', 'employee_id': self.ctx['emp1'].pk,
                 'at': timezone.now().isoformat()}
        synced = kiosk.post('/api/kiosk/sync/', {'sent_at': timezone.now().isoformat(), 'punches': [punch]}, format='json')
        self.assertEqual(synced.status_code, 200, synced.data)
        self.assertEqual(TimeEntry.objects.filter(employee=self.ctx['emp1']).count(), 1)
        self.assertEqual(kiosk.post('/api/kiosk/identify/', {'pin': '482915'}, format='json').status_code, 200)
        self.ctx['a1'].tap_token = 'tag'
        self.ctx['a1'].save()
        # 402 must never appear here; whether the phone is in the shop is another matter.
        self.assertNotEqual(api_client(self.ctx['emp1']).post('/api/tap/', {'tag': 'tag'}, format='json').status_code, 402)
        created = self.owner.post('/api/pairing-codes/', {'location': self.ctx['a1'].pk}, format='json')
        self.assertEqual(created.status_code, 201, created.data)
        self.assertTrue(DevicePairingCode.objects.filter(company=self.company).exists())

    def test_access_can_still_be_taken_away(self):
        self.assertEqual(self.owner.post(f"/api/employees/{self.ctx['emp1'].pk}/deactivate/").status_code, 200)
        self.assertEqual(self.owner.post(f"/api/employees/{self.ctx['emp1'].pk}/reactivate/").status_code, 402)

    def test_a_subscription_lifts_it(self):
        record = self.record(status='active')
        self.assertEqual(self.rename().status_code, 200)
        for status, code in [('trialing', 200), ('past_due', 200), ('unpaid', 402), ('canceled', 402), ('incomplete', 402)]:
            Subscription.objects.filter(pk=record.pk).update(status=status)
            self.assertEqual(self.rename().status_code, code, status)

    def test_a_test_order_does_not_count_in_live_mode(self):
        self.record(status='active')
        with override_settings(STRIPE_SECRET_KEY='sk_live_x', TERMS_VERSION='2027-01'):
            self.assertTrue(is_read_only(self.company))
            self.assertFalse(self.owner.get('/api/billing/').data['has_customer'])

    def test_not_during_the_trial_and_only_when_customers_can_order(self):
        self.signed_up(29)
        self.assertEqual(self.rename().status_code, 200)
        self.signed_up(31)
        for change in ({'PAYWALL_FROM': None}, {'STRIPE_SECRET_KEY': ''}, {'STRIPE_SECRET_KEY': 'sk_live_x'}):
            with override_settings(**change):
                self.assertEqual(self.rename().status_code, 200, change)

    def test_older_companies_get_30_days_from_the_start_of_the_paywall(self):
        with override_settings(PAYWALL_FROM=timezone.localdate() - timedelta(days=5)):
            self.assertFalse(is_read_only(self.company))

    def test_other_companies_subscriptions_do_not_help(self):
        Subscription.objects.create(company=self.ctx['company_b'], status='active')
        self.assertEqual(self.rename().status_code, 402)


@override_settings(**TEST_MODE)
class DailyTests(BillingTestCase):
    def run_daily(self):
        out = StringIO()
        call_command('billing_daily', stdout=out)
        return out.getvalue()

    def subscription(self, days_to_regular_price, **extra):
        end = int((timezone.now() + timedelta(days=days_to_regular_price)).timestamp())
        self.api.subscriptions.list.return_value = listing(
            stripe_subscription(discounts=[{'id': 'di_1', 'end': end}], **extra))

    def test_owner_is_reminded_once_six_weeks_ahead(self):
        self.record()
        self.subscription(60)
        self.run_daily()
        self.assertEqual(len(mail.outbox), 0)
        self.subscription(48)
        self.run_daily()
        self.run_daily()
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['owner@example.com'])
        self.assertIn('9,75 €', mail.outbox[0].body)
        self.assertIn('19,50 €', mail.outbox[0].body)

    def test_no_reminder_after_cancelling(self):
        self.record()
        self.subscription(48, cancel_at_period_end=True)
        self.run_daily()
        self.assertEqual(len(mail.outbox), 0)

    def test_one_failure_does_not_stop_the_others(self):
        self.record()
        Subscription.objects.create(company=self.ctx['company_b'], stripe_customer_id='cus_2')
        self.api.subscriptions.list.side_effect = [stripe.APIConnectionError('down'), listing()]
        with self.assertRaises(CommandError):
            self.run_daily()
        self.assertEqual(self.api.subscriptions.list.call_count, 2)

    def test_a_paying_company_cannot_be_deleted(self):
        self.record(status='active')
        with self.assertRaises(CommandError):
            call_command('delete_company', self.company.pk, confirm=self.company.name, stdout=StringIO())
        self.assertTrue(Company.objects.filter(pk=self.company.pk).exists())


@override_settings(**TEST_MODE)
class SetupTests(BillingTestCase):
    def run_setup(self, **options):
        with patch('apps.subscriptions.management.commands.setup_stripe.client', return_value=self.api):
            out = StringIO()
            call_command('setup_stripe', stdout=out, **options)
            return out.getvalue()

    def test_creates_everything_once(self):
        missing = stripe.InvalidRequestError('no', 'id', code='resource_missing')
        self.api.coupons.retrieve.side_effect = missing
        self.api.prices.list.return_value = listing()
        self.api.webhook_endpoints.list.return_value = listing()
        self.api.webhook_endpoints.create.return_value = obj(secret='whsec_new')
        for name, made in [('tax_rates', 'txr_1'), ('products', 'prod_1')]:
            getattr(self.api, name).create.return_value = obj(id=made)
        self.api.billing_portal.configurations.create.return_value = obj(id='bpc_1')
        self.assertIn('STRIPE_WEBHOOK_SECRET=whsec_new', self.run_setup())
        price = self.api.prices.create.call_args.kwargs['params']
        self.assertEqual(price['tiers'], [{'up_to': 24, 'unit_amount': 390}, {'up_to': 'inf', 'unit_amount': 320}])
        self.assertEqual(price['metadata'], {'tax_rate': 'txr_1', 'portal': 'bpc_1'})
        self.assertEqual(self.api.coupons.create.call_count, 2)

        self.api.reset_mock()
        self.api.coupons.retrieve.side_effect = None
        self.api.prices.list.return_value = listing({'id': 'price_1'})
        self.api.webhook_endpoints.list.return_value = listing({'url': 'https://shop.test/api/billing/webhook/'})
        self.run_setup()
        for part in (self.api.coupons, self.api.prices, self.api.webhook_endpoints, self.api.tax_rates):
            part.create.assert_not_called()

    def test_live_account_needs_to_be_named(self):
        with override_settings(STRIPE_SECRET_KEY='sk_live_x'), self.assertRaises(CommandError):
            self.run_setup()
        with self.assertRaises(CommandError):
            self.run_setup(live=True)
