from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from rest_framework.authtoken.models import Token
from .factory import (
    setup_full_test_context, create_user, create_company,
    create_location, create_employee_profile, create_shift,
    create_time_entry,
)
from datetime import datetime


class LocationViewTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.location = ctx['location_a']
        self.company = ctx['company_a']
        self.user = ctx['user_a']
        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    def test_list_locations(self):
        response = self.client.get('/api/locations/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_create_location(self):
        response = self.client.post('/api/locations/', {
            'company': self.company.id,
            'name': 'New Location',
            'address': '999 New Ave',
            'geofence_radius': 50.0,
            'coordinates': '51.1,12.5',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)


class EmployeeViewTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.company = ctx['company_a']
        self.location = ctx['location_a']
        self.user = ctx['user_a']
        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    def test_create_employee(self):
        new_user = create_user(username='newemp', email='newemp@test.com')
        response = self.client.post('/api/employees/', {
            'user_id': new_user.id,
            'company': self.company.id,
            'location': self.location.id,
            'contract_type': 'FULL_TIME',
            'hourly_wage': 15.00,
            'max_hours_per_week': 40.0,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_create_employee_below_minimum_wage_returns_400(self):
        new_user = create_user(username='lowwage', email='low@test.com')
        response = self.client.post('/api/employees/', {
            'user_id': new_user.id,
            'company': self.company.id,
            'location': self.location.id,
            'contract_type': 'FULL_TIME',
            'hourly_wage': 10.00,
            'max_hours_per_week': 40.0,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_list_employees(self):
        response = self.client.get('/api/employees/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class ShiftViewTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']
        self.location = ctx['location_a']
        self.user = ctx['user_a']
        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    def test_create_shift(self):
        response = self.client.post('/api/shifts/', {
            'employee': self.profile.id,
            'location': self.location.id,
            'start_time': '2026-07-24T09:00:00Z',
            'end_time': '2026-07-24T17:00:00Z',
            'break_minutes': 30,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_create_long_shift_without_break_returns_400(self):
        response = self.client.post('/api/shifts/', {
            'employee': self.profile.id,
            'location': self.location.id,
            'start_time': '2026-07-24T08:00:00Z',
            'end_time': '2026-07-24T17:01:00Z',
            'break_minutes': 15,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_shift_exceeding_10h_returns_400(self):
        response = self.client.post('/api/shifts/', {
            'employee': self.profile.id,
            'location': self.location.id,
            'start_time': '2026-07-24T07:00:00Z',
            'end_time': '2026-07-24T17:01:00Z',
            'break_minutes': 60,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class TimeEntryViewTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']
        self.user = ctx['user_a']
        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    def test_create_time_entry(self):
        response = self.client.post('/api/timeentries/', {
            'employee': self.profile.id,
            'clock_in': '2026-07-24T09:00:00Z',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_create_with_clock_out(self):
        response = self.client.post('/api/timeentries/', {
            'employee': self.profile.id,
            'clock_in': '2026-07-24T09:00:00Z',
            'clock_out': '2026-07-24T17:00:00Z',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_list_with_filter_by_status(self):
        create_time_entry(self.profile, status='PENDING')
        create_time_entry(self.profile, status='APPROVED')
        response = self.client.get('/api/timeentries/?status=PENDING')
        results = response.json()['results']
        for entry in results:
            self.assertEqual(entry['status'], 'PENDING')

    def test_list_pagination(self):
        for i in range(5):
            create_time_entry(self.profile)
        response = self.client.get('/api/timeentries/')
        self.assertIn('results', response.json())
        self.assertIn('count', response.json())
