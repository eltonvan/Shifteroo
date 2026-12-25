import csv
import io
import json
import zipfile
from datetime import timedelta
from io import StringIO

from django.contrib.auth.models import User
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.companies.models import AuditLog, Company, KioskPunch, TimeEntry, TimeEntryCorrection
from .factory import (
    create_employee_profile, create_kiosk_device, create_shift, create_task, create_user, setup_full_test_context,
)


class Base(TestCase):
    def setUp(self):
        self.ctx = setup_full_test_context()
        for side in 'ab':
            profile, user = self.ctx[f'profile_{side}'], self.ctx[f'user_{side}']
            company, location = self.ctx[f'company_{side}'], self.ctx[f'location_{side}']
            profile.set_pin('123456')
            profile.save()
            start = timezone.now() - timedelta(days=2)
            shift = create_shift(profile, location, start_time=start, end_time=start + timedelta(hours=8))
            entry = TimeEntry.objects.create(employee=profile, shift=shift, clock_in=start,
                                             clock_out=start + timedelta(hours=8))
            TimeEntryCorrection.objects.create(time_entry=entry, corrected_by=user, reason=f'=grund_{side}', changes={'a': 1})
            AuditLog.objects.create(time_entry=entry, changed_by=user, action='UPDATE', payload={})
            KioskPunch.objects.create(company=company, location=location, employee=profile, client_id='1', action='IN',
                                      device=create_kiosk_device(company, location), punched_at=start, status='OK',
                                      time_entry=entry)
            create_task(profile, user, title=f'aufgabe_{side}')


class FullExportTests(Base):
    def fetch(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client.get('/api/export/full/')

    def test_contains_the_whole_company_and_nobody_elses(self):
        response = self.fetch(self.ctx['user_a'])
        self.assertEqual(response.status_code, 200)
        archive = zipfile.ZipFile(io.BytesIO(response.content))
        data = json.loads(archive.read('daten.json'))
        for table in ('betrieb', 'standorte', 'mitarbeiter', 'schichten', 'zeiteintraege', 'korrekturen',
                      'protokoll', 'tablet_stempelungen', 'aufgaben'):
            self.assertEqual(len(data[table]), 1, table)
        everything = b''.join(archive.read(n) for n in archive.namelist()).decode()
        for foreign in ('user_b', 'Company B', 'grund_b', 'aufgabe_b'):
            self.assertNotIn(foreign, everything)

    def test_leaves_out_secrets(self):
        profile = self.ctx['profile_a']
        archive = zipfile.ZipFile(io.BytesIO(self.fetch(self.ctx['user_a']).content))
        everything = b''.join(archive.read(n) for n in archive.namelist()).decode()
        for secret in (profile.pin_hash, profile.pin_lookup, profile.pin_offline, self.ctx['user_a'].password):
            self.assertNotIn(secret, everything)

    def test_spreadsheet_formulas_are_defused_in_csv_only(self):
        archive = zipfile.ZipFile(io.BytesIO(self.fetch(self.ctx['user_a']).content))
        rows = list(csv.DictReader(io.StringIO(archive.read('korrekturen.csv').decode('utf-8-sig')), delimiter=';'))
        self.assertEqual(rows[0]['reason'], "'=grund_a")
        self.assertEqual(json.loads(archive.read('daten.json'))['korrekturen'][0]['reason'], '=grund_a')

    def test_only_the_owner_may_download_it(self):
        for role in ('SUPERVISOR', 'EMPLOYEE'):
            user = create_user(username=role)
            create_employee_profile(user, self.ctx['company_a'], self.ctx['location_a'], role=role)
            self.assertEqual(self.fetch(user).status_code, 403)
        self.assertEqual(APIClient().get('/api/export/full/').status_code, 401)


class DeleteCompanyTests(Base):
    def run_command(self, **options):
        call_command('delete_company', self.ctx['company_a'].pk, stdout=StringIO(), **options)

    def test_dry_run_and_wrong_name_delete_nothing(self):
        self.run_command()
        with self.assertRaises(CommandError):
            self.run_command(confirm='Company')
        self.assertEqual(Company.objects.count(), 2)
        self.assertEqual(TimeEntry.objects.count(), 2)

    def test_removes_one_company_completely_and_keeps_the_other(self):
        self.run_command(confirm='Company A')
        self.assertEqual(list(Company.objects.values_list('name', flat=True)), ['Company B'])
        self.assertEqual(list(User.objects.values_list('username', flat=True)), ['user_b'])
        for model in (TimeEntry, TimeEntryCorrection, AuditLog, KioskPunch):
            self.assertEqual(model.objects.count(), 1, model.__name__)

    def test_refuses_to_delete_a_superuser(self):
        User.objects.filter(username='user_a').update(is_superuser=True)
        with self.assertRaises(CommandError):
            self.run_command(confirm='Company A')
        self.assertEqual(Company.objects.count(), 2)
