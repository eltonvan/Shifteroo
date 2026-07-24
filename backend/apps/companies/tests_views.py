from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient
from django.contrib.auth.models import User
from .models import CompanyEmployeeProfile, Location, Company

class TestEmployeeViews(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='testuser',
            email='test@example.com',
            password='testpass123'
        )
        self.company = Company.objects.create(
            name='Test Company',
            address='123 Test St',
            tax_id='TEST123'
        )
        self.location = Location.objects.create(
            company=self.company,
            name='Test Location',
            address='456 Test Ave',
            geofence_radius=100.0,
            coordinates='40.7128,-74.0060'
        )
        self.employee_profile = CompanyEmployeeProfile.objects.create(
            user=self.user,
            location=self.location,
            contract_type='MINIJOB',
            minijob_monthly_cap=450.00
        )
        self.client.force_authenticate(user=self.user)

    def test_employee_profile_list(self):
        url = reverse('companyemployeeprofile-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_shift_creation(self):
        url = reverse('shift-list')
        data = {
            'employee': self.employee_profile.id,
            'location': self.location.id,
            'start_time': '2023-01-01T09:00:00Z',
            'end_time': '2023-01-01T17:00:00Z',
            'break_minutes': 30
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
