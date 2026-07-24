from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient
from django.contrib.auth.models import User
from .models import CompanyEmployeeProfile

class TestEmployeeViews(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='testuser',
            email='test@example.com',
            password='testpass123'
        )
        self.employee_profile = CompanyEmployeeProfile.objects.create(
            user=self.user,
            contract_type='MINIJOB',
            minijob_monthly_cap=450.00
        )

    def test_employee_profile_list(self):
        url = reverse('companyemployeeprofile-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_shift_creation(self):
        # This will verify we can make requests to the API
        url = reverse('shift-list')
        data = {
            'employee': self.employee_profile.id,
            'start_time': '2023-01-01T09:00:00Z',
            'end_time': '2023-01-01T17:00:00Z',
            'break_minutes': 30
        }
        
        # We don't expect this to work perfectly due to DB issues,
        # but just checking we can hit the endpoint  
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)