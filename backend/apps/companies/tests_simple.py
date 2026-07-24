from django.test import TestCase
from django.contrib.auth.models import User
from .models import CompanyEmployeeProfile

# Test that we can import and create employee profiles

class SimpleEmployeeTest(TestCase):
    def test_employee_profile_creation(self):
        """
        Test that we can create an employee profile with basic fields
        """
        user = User.objects.create_user(
            username='testuser',
            email='test@example.com',
            password='testpass123'
        )
        
        # This should work without any relationship conflicts
        profile = CompanyEmployeeProfile.objects.create(
            user=user,
            contract_type='MINIJOB',
            minijob_monthly_cap=450.00
        )
        
        self.assertEqual(profile.user.username, 'testuser')
        self.assertEqual(profile.contract_type, 'MINIJOB')
        self.assertEqual(profile.minijob_monthly_cap, 450.00)