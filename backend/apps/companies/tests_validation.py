from django.test import TestCase
from django.contrib.auth.models import User
from .models import CompanyEmployeeProfile, Location, Company

class ValidationTests(TestCase):
    def setUp(self):
        # Create a company and location for testing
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
        
        self.user = User.objects.create_user(
            username='testuser',
            email='test@example.com',
            password='testpass123'
        )

    def test_employee_profile_requires_all_fields(self):
        """Test that creating profile without required fields raises appropriate errors"""
        # Test missing user
        with self.assertRaises(Exception):
            CompanyEmployeeProfile.objects.create(
                contract_type='MINIJOB',
                minijob_monthly_cap=450.00
            )
        
        # Test missing location
        with self.assertRaises(Exception):
            CompanyEmployeeProfile.objects.create(
                user=self.user,
                contract_type='MINIJOB',
                minijob_monthly_cap=450.00
            )
        
        # Test missing contract type
        with self.assertRaises(Exception):
            CompanyEmployeeProfile.objects.create(
                user=self.user,
                location=self.location,
                minijob_monthly_cap=450.00
            )

    def test_valid_employee_profile_creation(self):
        """Test that valid employee profile is created successfully"""
        profile = CompanyEmployeeProfile.objects.create(
            user=self.user,
            location=self.location,
            contract_type='MINIJOB',
            minijob_monthly_cap=450.00
        )
        
        self.assertEqual(profile.user.username, 'testuser')
        self.assertEqual(profile.contract_type, 'MINIJOB')
        self.assertEqual(profile.minijob_monthly_cap, 450.00)