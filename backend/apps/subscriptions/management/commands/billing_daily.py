"""Once a day: copy subscriptions from Stripe, report head counts, remind of the regular price.

    python manage.py billing_daily
"""
import logging

from django.core.management.base import BaseCommand, CommandError

from apps.subscriptions import billing
from apps.subscriptions.access import billing_enabled, live_mode
from apps.subscriptions.models import Subscription

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = 'Syncs subscriptions and seats with Stripe and sends price reminders. Run daily.'

    def handle(self, *args, **options):
        if not billing_enabled():
            self.stdout.write('Billing is not configured. Nothing to do.')
            return
        failed = reminded = 0
        records = Subscription.objects.filter(livemode=live_mode()).exclude(stripe_customer_id='')
        for record in records.select_related('company'):
            try:  # one company's problem must not stop the others
                reminded += billing.remind_of_regular_price(billing.sync(record.company, push_seats=True))
            except Exception:
                failed += 1
                logger.exception('Daily billing failed for company %s', record.company_id)
        self.stdout.write(f'{records.count()} checked, {reminded} reminded, {failed} failed')
        if failed:
            raise CommandError(f'{failed} companies failed, see the log.')
