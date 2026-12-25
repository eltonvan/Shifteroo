from datetime import UTC, datetime

from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from apps.authentication.models import AuthToken as Token
from unittest.mock import patch
from .factory import (
    setup_full_test_context, create_user, create_company,
    create_location, create_employee_profile, create_shift,
    create_time_entry,
)


# Only finished entries can be approved.
FINISHED = (datetime(2026, 7, 20, 8, tzinfo=UTC), datetime(2026, 7, 20, 14, tzinfo=UTC))


class AuditLogAutoCreationTests(TestCase):
    """Verify AuditLog entries are auto-created on TimeEntry CRUD."""

    def setUp(self):
        ctx = setup_full_test_context()
        self.company = ctx['company_a']
        self.location = ctx['location_a']
        self.user = ctx['user_a']
        self.profile = ctx['profile_a']

        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.raw_key}')

    def test_create_time_entry_creates_audit_log(self):
        from apps.companies.models import AuditLog

        response = self.client.post('/api/timeentries/', {
            'employee': self.profile.id,
            'clock_in': '2026-07-24T09:00:00Z',
            'reason': 'Manual entry',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        entry_id = response.data['id']
        self.assertTrue(AuditLog.objects.filter(
            time_entry_id=entry_id, action='CREATE'
        ).exists())

    def test_update_time_entry_creates_audit_log(self):
        from apps.companies.models import AuditLog

        entry = create_time_entry(self.profile, *FINISHED)
        response = self.client.patch(
            f'/api/timeentries/{entry.id}/',
            {'status': 'APPROVED'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.assertTrue(AuditLog.objects.filter(
            time_entry=entry, action='UPDATE'
        ).exists())

    def test_approving_auto_sets_approved_by(self):
        entry = create_time_entry(self.profile, *FINISHED)
        response = self.client.patch(
            f'/api/timeentries/{entry.id}/',
            {'status': 'APPROVED'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        entry.refresh_from_db()
        self.assertEqual(entry.approved_by, self.user)

    def test_time_entries_cannot_be_deleted(self):
        entry = create_time_entry(self.profile)
        response = self.client.delete(f'/api/timeentries/{entry.id}/')
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_audit_log_is_read_only(self):
        from apps.companies.models import AuditLog
        entry = create_time_entry(self.profile)

        response = self.client.post('/api/auditlogs/', {
            'time_entry': entry.id,
            'action': 'UPDATE',
            'payload': {'test': True},
        }, format='json')
        self.assertIn(response.status_code, [status.HTTP_405_METHOD_NOT_ALLOWED, status.HTTP_403_FORBIDDEN])

    def test_cannot_delete_audit_log(self):
        from apps.companies.models import AuditLog
        entry = create_time_entry(self.profile)
        log = AuditLog.objects.create(
            time_entry=entry, changed_by=self.user,
            action='CREATE', payload={'test': True},
        )

        response = self.client.delete(f'/api/auditlogs/{log.id}/')
        self.assertIn(response.status_code, [
            status.HTTP_405_METHOD_NOT_ALLOWED,
            status.HTTP_403_FORBIDDEN,
        ])

    def test_audit_log_has_user_info(self):
        from apps.companies.models import AuditLog

        entry = create_time_entry(self.profile, *FINISHED)
        self.client.patch(
            f'/api/timeentries/{entry.id}/',
            {'status': 'APPROVED'},
            format='json',
        )

        log = AuditLog.objects.filter(time_entry=entry, action='UPDATE').first()
        self.assertIsNotNone(log)
        self.assertEqual(log.changed_by, self.user)


class AuditLogScopingTests(TestCase):
    """Verify users see only their company's audit logs."""

    def setUp(self):
        ctx = setup_full_test_context()
        self.profile_a = ctx['profile_a']
        self.profile_b = ctx['profile_b']
        self.user_a = ctx['user_a']
        self.user_b = ctx['user_b']

        from apps.companies.models import AuditLog
        self.entry_a = create_time_entry(self.profile_a)
        self.entry_b = create_time_entry(self.profile_b)
        self.log_a = AuditLog.objects.create(
            time_entry=self.entry_a, action='CREATE', payload={'a': 1})
        self.log_b = AuditLog.objects.create(
            time_entry=self.entry_b, action='CREATE', payload={'b': 2})

        self.client_a = APIClient()
        token_a, _ = Token.objects.get_or_create(user=self.user_a)
        self.client_a.credentials(HTTP_AUTHORIZATION=f'Token {token_a.raw_key}')

    def test_user_sees_only_own_audit_logs(self):
        response = self.client_a.get('/api/auditlogs/')
        ids = [item['id'] for item in response.json()['results']]
        self.assertIn(self.log_a.id, ids)
        self.assertNotIn(self.log_b.id, ids)
