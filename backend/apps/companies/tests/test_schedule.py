"""Calendar editing, voided entries, paid time and Google sign-in."""
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.companies.models import CompanyEmployeeProfile, Shift, TimeEntry
from .factory import api_client, create_shift, create_user
from .test_roles import RoleTestCase


class ScheduleTests(RoleTestCase):
    def setUp(self):
        super().setUp()
        self.start = (timezone.now() + timedelta(days=2)).replace(hour=8, minute=0, second=0, microsecond=0)

    def shift(self, employee, offset_days=0, location=None, **kwargs):
        start = self.start + timedelta(days=offset_days)
        return create_shift(employee, location or employee.location, start_time=start,
                            end_time=start + timedelta(hours=4), break_minutes=0, **kwargs)

    def test_week_filter(self):
        inside, outside = self.shift(self.emp1), self.shift(self.emp1, 14)
        response = self.as_owner.get('/api/shifts/', {
            'start_time__gte': self.start.isoformat(),
            'start_time__lt': (self.start + timedelta(days=7)).isoformat()})
        self.assertEqual(self.ids(response), {inside.id})
        self.assertNotIn(outside.id, self.ids(response))

    def test_move_shift_to_colleague_but_never_overlap(self):
        first, second = self.shift(self.emp1), self.shift(self.emp2)
        self.status(400, self.as_owner, 'patch', f'/api/shifts/{first.id}/', {'employee': self.emp2.id})
        second.delete()
        self.status(200, self.as_owner, 'patch', f'/api/shifts/{first.id}/',
                    {'employee': self.emp2.id, 'location': self.a2.id})

    def test_publish_week_within_own_scope(self):
        mine, other = self.shift(self.emp1), self.shift(self.emp2)
        window = {'start': self.start.isoformat(), 'end': (self.start + timedelta(days=7)).isoformat()}
        self.status(403, self.as_emp, 'post', '/api/shifts/publish/', window)
        self.assertEqual(self.status(200, self.as_sup, 'post', '/api/shifts/publish/', window).data['published'], 1)
        mine.refresh_from_db()
        other.refresh_from_db()
        self.assertEqual((mine.status, other.status), ('PUBLISHED', 'DRAFT'))
        self.status(400, self.as_sup, 'post', '/api/shifts/publish/', {})


class VoidAndPayTests(RoleTestCase):
    def export_row(self, profile):
        start = self.entry_emp1.clock_in.date().isoformat()
        data = self.as_owner.get(f'/api/reports/timesheet-export/?start_date={start}&end_date={start}').data
        return next((r for r in data['employees'] if r['employee_id'] == profile.id), None)

    def test_breaks_are_not_paid(self):
        TimeEntry.objects.filter(pk=self.entry_emp1.pk).update(break_minutes=30, status='APPROVED')
        row = self.export_row(self.emp1)
        self.assertEqual((row['total_hours'], row['gross_wages_eur']), (4.5, '67.50'))

    def test_voided_entry_is_kept_logged_and_ignored(self):
        url = f'/api/timeentries/{self.entry_emp1.id}/'
        self.status(400, self.as_owner, 'patch', url, {'is_void': True})
        self.status(200, self.as_owner, 'patch', url, {'is_void': True, 'reason': 'Doppelt erfasst'})
        self.assertIsNone(self.export_row(self.emp1))
        self.assertTrue(TimeEntry.objects.filter(pk=self.entry_emp1.pk).exists())
        row = self.as_owner.get('/api/time-corrections/').data['results'][0]
        self.assertEqual(row['changes']['is_void'], {'old': False, 'new': True})

    def test_employee_reads_corrections_of_own_entries_only(self):
        for entry, reason in ((self.entry_emp1, 'mine'), (self.entry_emp2, 'theirs')):
            self.status(200, self.as_owner, 'patch', f'/api/timeentries/{entry.id}/',
                        {'break_minutes': 15, 'reason': reason})
        rows = self.as_emp.get('/api/time-corrections/').data['results']
        self.assertEqual([r['reason'] for r in rows], ['mine'])


@override_settings(GOOGLE_CLIENT_ID='client')
class GoogleLoginTests(RoleTestCase):
    def google(self, email, verified=True):
        claims = {'aud': 'client', 'email': email, 'email_verified': verified}
        with patch('google.oauth2.id_token.verify_oauth2_token', return_value=claims):
            return APIClient().post('/api/auth/google/', {'id_token': 't'}, format='json')

    def test_new_verified_address_gets_an_account(self):
        self.assertEqual(self.google('new@gmail.com').status_code, 200)
        self.assertFalse(User.objects.get(email='new@gmail.com').has_usable_password())

    def test_unverified_address_is_refused(self):
        self.assertEqual(self.google('new@gmail.com', verified=False).status_code, 400)

    def test_password_accounts_are_not_taken_over(self):
        create_user(username='squatter', email='victim@gmail.com')
        self.assertEqual(self.google('victim@gmail.com').status_code, 409)

    def test_invited_employee_may_use_google(self):
        CompanyEmployeeProfile.objects.filter(pk=self.emp1.pk).update(must_change_password=True)
        self.assertEqual(self.google('emp1@example.com').status_code, 200)
