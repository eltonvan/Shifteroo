from django.test import TestCase
from django.contrib.auth.models import User
from .models import CompanyEmployeeProfile, Shift, TimeEntry, Location, Company
from datetime import datetime, timedelta

class TestEmployeeModels(TestCase):
    def setUp(self):
        # Create a company and location first for the test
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
        self.employee_profile = CompanyEmployeeProfile.objects.create(
            user=self.user,
            location=self.location,
            contract_type='MINIJOB',
            minijob_monthly_cap=450.00
        )

    def test_employee_profile_creation(self):
        self.assertEqual(self.employee_profile.user.username, 'testuser')
        self.assertEqual(self.employee_profile.contract_type, 'MINIJOB')

    def test_shift_creation(self):
        shift = Shift.objects.create(
            employee=self.employee_profile,
            start_time=datetime.now(),
            end_time=datetime.now() + timedelta(hours=8),
            break_minutes=30
        )
        self.assertEqual(shift.employee, self.employee_profile)
        
    def test_time_entry_creation(self):
        time_entry = TimeEntry.objects.create(
            employee=self.employee_profile,
            clock_in=datetime.now()
        )
        self.assertEqual(time_entry.employee, self.employee_profile)

class TestEmployeeUtils(TestCase):
    def setUp(self):
        # Create a company and location first for the test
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
        self.employee_profile = CompanyEmployeeProfile.objects.create(
            user=self.user,
            location=self.location,
            contract_type='MINIJOB',
            minijob_monthly_cap=450.00
        )

    def test_compliance_validation(self):
        # Import the function directly since it wasn't in a proper module before
        from companies.utils import validate_shift_compliance
        
        # Simple compliance check - should not raise an exception
        result = validate_shift_compliance(
            datetime.now(), 
            datetime.now() + timedelta(hours=8), 
            30
        )
        self.assertEqual(result['status'], 'compliant')

    def test_clock_out_validation(self):
        from companies.utils import is_valid_clock_out
        
        # Create a time entry to test clock-out validation  
        time_entry = TimeEntry.objects.create(
            employee=self.employee_profile,
            clock_in=datetime.now()
        )

        try:
            # This should not raise an exception since our implementation is simple
            is_valid_clock_out(time_entry.clock_in, datetime.now() + timedelta(hours=8), self.employee_profile)
            success = True
        except Exception as e:
            success = False
            
        self.assertTrue(success)