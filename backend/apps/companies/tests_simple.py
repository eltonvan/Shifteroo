from django.test import TestCase
from django.contrib.auth.models import User
from .models import CompanyEmployeeProfile, Location, Company

# Test that we can import and create employee profiles

class SimpleEmployeeTest(TestCase):
    def test_employee_profile_creation(self):
        """
        Test that we can create an employee profile with basic fields
        """
        # Create a company and location first (which is how the real tests work)
        company = Company.objects.create(
            name='Test Company',
            address='123 Test St',
            tax_id='TEST123'
        )
        
        location = Location.objects.create(
            company=company,
            name='Test Location',
            address='456 Test Ave',
            geofence_radius=100.0,
            coordinates='40.7128,-74.0060'
        )
        
        user = User.objects.create_user(
            username='testuser',
            email='test@example.com',
            password='testpass123'
        )
        
        # This should work without any relationship conflicts
        profile = CompanyEmployeeProfile.objects.create(
            user=user,
            location=location,
            contract_type='MINIJOB',
            minijob_monthly_cap=450.00
        )
        
        self.assertEqual(profile.user.username, 'testuser')
        self.assertEqual(profile.contract_type, 'MINIJOB')
        self.assertEqual(profile.minijob_monthly_cap, 450.00)