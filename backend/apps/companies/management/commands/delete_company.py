"""Erases a company after its contract has ended.

Recorded time is never deleted while a company uses Shifteroo. This is for afterwards, once the
company had time to export its data. Without --confirm it only shows what would go.

    python manage.py delete_company 12
    python manage.py delete_company 12 --confirm "Café Beispiel"
"""
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.companies.models import (
    AuditLog, Company, CompanyEmployeeProfile, KioskPunch, Location, Shift, TimeEntry, TimeEntryCorrection,
)

from apps.subscriptions.models import Subscription


class Command(BaseCommand):
    help = 'Deletes a company with all its data and accounts. Dry run without --confirm.'

    def add_arguments(self, parser):
        parser.add_argument('company_id', type=int)
        parser.add_argument('--confirm', metavar='NAME', help='exact company name; really deletes')

    @transaction.atomic
    def handle(self, *args, company_id, confirm=None, **options):
        company = Company.objects.select_for_update().filter(pk=company_id).first()
        if not company:
            raise CommandError(f'No company with id {company_id}.')
        user_ids = list(CompanyEmployeeProfile.objects.filter(company=company).values_list('user_id', flat=True))
        if User.objects.filter(pk__in=user_ids, is_superuser=True).exists():
            raise CommandError('A superuser belongs to this company. Remove that membership first.')

        subscription = Subscription.objects.filter(company=company).first()
        if subscription and subscription.status in Subscription.LIVE_STATUSES:
            raise CommandError('The subscription is still running. Cancel it in Stripe first, or it keeps charging.')

        # Order matters: working time is protected against being deleted along with a person.
        entries = TimeEntry.objects.filter(employee__company=company)
        steps = [
            ('tablet punches', KioskPunch.objects.filter(company=company)),
            ('corrections', TimeEntryCorrection.objects.filter(time_entry__in=entries)),
            ('audit log', AuditLog.objects.filter(time_entry__in=entries)),
            ('time entries', entries),
            ('shifts', Shift.objects.filter(employee__company=company)),
            ('accounts', User.objects.filter(pk__in=user_ids)),
            ('locations', Location.objects.filter(company=company)),
        ]
        self.stdout.write(f'{company.name} (id {company.pk})')
        for label, query in steps:
            self.stdout.write(f'  {label}: {query.count()}')

        if confirm is None:
            self.stdout.write('Nothing deleted. Repeat with --confirm "<exact company name>".')
            return
        if confirm != company.name:
            raise CommandError('The name does not match. Nothing deleted.')
        for _, query in steps:
            query.delete()
        company.delete()
        self.stdout.write(self.style.SUCCESS(
            'Deleted. Backups still hold the data until they expire; delete again after restoring one.'))
