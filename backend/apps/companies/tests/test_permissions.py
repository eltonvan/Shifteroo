from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from .factory import (
    setup_full_test_context, create_user, create_company,
    create_location, create_employee_profile,
)
from rest_framework.authtoken.models import Token
from apps.tasks.models import Task


class CompanyScopingTests(TestCase):
    """Verify users can only see their own company's data."""

    def setUp(self):
        ctx = setup_full_test_context()
        self.company_a = ctx['company_a']
        self.company_b = ctx['company_b']
        self.location_a = ctx['location_a']
        self.location_b = ctx['location_b']
        self.user_a = ctx['user_a']
        self.user_b = ctx['user_b']
        self.profile_a = ctx['profile_a']
        self.profile_b = ctx['profile_b']

        # Create shifts and time entries for both companies
        from .factory import create_shift, create_time_entry
        self.shift_a = create_shift(self.profile_a, self.location_a)
        self.shift_b = create_shift(self.profile_b, self.location_b)
        self.entry_a = create_time_entry(self.profile_a)
        self.entry_b = create_time_entry(self.profile_b)

        self.client_a = APIClient()
        token_a, _ = Token.objects.get_or_create(user=self.user_a)
        self.client_a.credentials(HTTP_AUTHORIZATION=f'Token {token_a.key}')

        self.client_b = APIClient()
        token_b, _ = Token.objects.get_or_create(user=self.user_b)
        self.client_b.credentials(HTTP_AUTHORIZATION=f'Token {token_b.key}')

    def test_user_sees_only_own_company(self):
        response = self.client_a.get('/api/companies/')
        ids = [item['id'] for item in response.json()['results']]
        self.assertIn(self.company_a.id, ids)
        self.assertNotIn(self.company_b.id, ids)

    def test_user_sees_only_own_locations(self):
        response = self.client_a.get('/api/locations/')
        ids = [item['id'] for item in response.json()['results']]
        self.assertIn(self.location_a.id, ids)
        self.assertNotIn(self.location_b.id, ids)

    def test_user_sees_only_own_employees(self):
        response = self.client_a.get('/api/employees/')
        ids = [item['id'] for item in response.json()['results']]
        self.assertIn(self.profile_a.id, ids)
        self.assertNotIn(self.profile_b.id, ids)

    def test_user_sees_only_own_shifts(self):
        response = self.client_a.get('/api/shifts/')
        ids = [item['id'] for item in response.json()['results']]
        self.assertIn(self.shift_a.id, ids)
        self.assertNotIn(self.shift_b.id, ids)

    def test_user_sees_only_own_time_entries(self):
        response = self.client_a.get('/api/timeentries/')
        ids = [item['id'] for item in response.json()['results']]
        self.assertIn(self.entry_a.id, ids)
        self.assertNotIn(self.entry_b.id, ids)

    def test_user_cannot_create_shift_for_other_company(self):
        response = self.client_b.post('/api/shifts/', {
            'employee': self.profile_a.id,
            'location': self.location_a.id,
            'start_time': '2026-07-24T09:00:00Z',
            'end_time': '2026-07-24T17:00:00Z',
            'break_minutes': 30,
        }, format='json')
        # Should either be 400 (validation error) or 200 with wrong data
        # The important thing is the shift should NOT belong to other company
        self.assertIn(response.status_code, [400, 403, 404])

    def test_user_cannot_create_time_entry_for_other_company(self):
        response = self.client_b.post('/api/timeentries/', {
            'employee': self.profile_a.id,
            'clock_in': '2026-07-24T09:00:00Z',
            'clock_out': '2026-07-24T17:00:00Z',
        }, format='json')
        self.assertIn(response.status_code, [400, 403, 404])

    def test_user_cannot_create_task_for_other_company(self):
        """User from company B cannot assign a task to company A's employee."""
        response = self.client_b.post('/api/tasks/', {
            'title': 'Cross-company task',
            'assigned_to_id': self.profile_a.id,
            'frequency': 'DAILY',
        }, format='json')
        self.assertIn(response.status_code, [400, 403])
        self.assertFalse(
            Task.objects.filter(title='Cross-company task').exists()
        )


class UnauthenticatedAccessTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_all_protected_endpoints_return_401(self):
        protected_urls = [
            '/api/locations/',
            '/api/employees/',
            '/api/shifts/',
            '/api/timeentries/',
            '/api/auditlogs/',
            '/api/tasks/',
            '/api/timesheet-entries/',
            '/api/time-cards/',
        ]
        for url in protected_urls:
            response = self.client.get(url)
            self.assertEqual(
                response.status_code, status.HTTP_401_UNAUTHORIZED,
                f'GET {url} returned {response.status_code} instead of 401'
            )


class CompanyCreateTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_user = create_user(username='admin', is_staff=True, is_superuser=True)
        token, _ = Token.objects.get_or_create(user=self.admin_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    def test_create_company(self):
        response = self.client.post('/api/companies/', {
            'name': 'NewCo',
            'address': '789 New St',
            'tax_id': 'NEW123',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['name'], 'NewCo')

    def test_company_has_auto_timestamps(self):
        response = self.client.post('/api/companies/', {
            'name': 'TimeCo',
            'address': '1 Time St',
            'tax_id': 'TIME01',
        }, format='json')
        self.assertIn('created_at', response.data)
        self.assertIn('updated_at', response.data)
