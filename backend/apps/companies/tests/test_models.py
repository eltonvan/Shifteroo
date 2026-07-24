from django.test import TestCase
from django.db.utils import IntegrityError
from .factory import (
    setup_full_test_context, create_user, create_company, create_location,
    create_employee_profile, create_shift, create_time_entry,
    create_subscription,
)
from apps.companies.models import (
    Company, Location, CompanyEmployeeProfile,
    Shift, TimeEntry, AuditLog,
)


class CompanyModelTests(TestCase):
    def setUp(self):
        self.company = create_company()

    def test_creation(self):
        self.assertEqual(str(self.company), 'Test Company')

    def test_auto_timestamps(self):
        self.assertIsNotNone(self.company.created_at)
        self.assertIsNotNone(self.company.updated_at)

    def test_unique_tax_id(self):
        with self.assertRaises(Exception):
            create_company(tax_id='TEST123')
            create_company(tax_id='TEST123')

    def test_default_fields(self):
        self.assertEqual(self.company.name, 'Test Company')
        self.assertEqual(self.company.address, '123 Test St')


class LocationModelTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.location = ctx['location_a']
        self.company = ctx['company_a']

    def test_creation(self):
        self.assertEqual(str(self.location), 'Test Location')

    def test_auto_timestamps(self):
        self.assertIsNotNone(self.location.created_at)
        self.assertIsNotNone(self.location.updated_at)

    def test_company_relationship(self):
        self.assertEqual(self.location.company, self.company)

    def test_cascade_delete(self):
        self.company.delete()
        self.assertFalse(Location.objects.filter(id=self.location.id).exists())


class CompanyEmployeeProfileModelTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']
        self.user = ctx['user_a']
        self.company = ctx['company_a']
        self.location = ctx['location_a']

    def test_creation(self):
        self.assertEqual(str(self.profile), self.user.username)

    def test_auto_timestamps(self):
        self.assertIsNotNone(self.profile.created_at)
        self.assertIsNotNone(self.profile.updated_at)

    def test_company_relationship(self):
        self.assertEqual(self.profile.company, self.company)

    def test_default_hourly_wage(self):
        self.assertEqual(float(self.profile.hourly_wage), 13.00)

    def test_user_one_to_one_constraint(self):
        with self.assertRaises(Exception):
            create_employee_profile(self.user, self.company, self.location)

    def test_contract_type_choices(self):
        for choice, _ in CompanyEmployeeProfile.CONTRACT_TYPES:
            profile = create_employee_profile(
                create_user(username=f'user_{choice}'),
                self.company, self.location,
                contract_type=choice,
            )
            self.assertEqual(profile.contract_type, choice)


class ShiftModelTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']
        self.location = ctx['location_a']

    def test_creation(self):
        shift = create_shift(self.profile, self.location)
        self.assertIn('Shift', str(shift))

    def test_default_status(self):
        shift = create_shift(self.profile, self.location)
        self.assertEqual(shift.status, 'DRAFT')

    def test_default_break_minutes(self):
        shift = create_shift(self.profile, self.location)
        self.assertEqual(shift.break_minutes, 30)

    def test_auto_timestamps(self):
        shift = create_shift(self.profile, self.location)
        self.assertIsNotNone(shift.created_at)
        self.assertIsNotNone(shift.updated_at)


class TimeEntryModelTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']

    def test_creation(self):
        entry = create_time_entry(self.profile)
        self.assertIn(self.profile.user.first_name, str(entry))

    def test_default_status(self):
        entry = create_time_entry(self.profile)
        self.assertEqual(entry.status, 'PENDING')

    def test_default_break_minutes(self):
        entry = create_time_entry(self.profile)
        self.assertEqual(entry.break_minutes, 0)

    def test_clock_out_can_be_null(self):
        entry = create_time_entry(self.profile, clock_out=None)
        self.assertIsNone(entry.clock_out)

    def test_auto_timestamps(self):
        entry = create_time_entry(self.profile)
        self.assertIsNotNone(entry.created_at)
        self.assertIsNotNone(entry.updated_at)

    def test_status_choices(self):
        for choice, _ in TimeEntry.TIME_ENTRY_STATUS_CHOICES:
            entry = create_time_entry(self.profile, status=choice)
            self.assertEqual(entry.status, choice)


class AuditLogModelTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']
        self.entry = create_time_entry(self.profile)

    def test_creation(self):
        log = AuditLog.objects.create(
            time_entry=self.entry, action='CREATE', payload={'test': True},
        )
        self.assertIn('CREATE', str(log))

    def test_auto_timestamp(self):
        log = AuditLog.objects.create(
            time_entry=self.entry, action='CREATE', payload={'test': True},
        )
        self.assertIsNotNone(log.timestamp)


class SubscriptionModelTests(TestCase):
    def setUp(self):
        self.user = create_user(username='subuser')

    def test_creation(self):
        sub = create_subscription(self.user)
        self.assertIn('subuser', str(sub))

    def test_default_plan_is_free(self):
        sub = create_subscription(self.user)
        self.assertEqual(sub.plan, 'FREE')

    def test_plan_choices_match_plans_py(self):
        from apps.subscriptions.models import PLAN_CHOICES
        plan_keys = [k for k, v in PLAN_CHOICES]
        self.assertIn('FREE', plan_keys)
        self.assertIn('STARTER', plan_keys)
        self.assertIn('PREMIUM', plan_keys)
        self.assertNotIn('BASIC', plan_keys)
        self.assertNotIn('ENTERPRISE', plan_keys)

    def test_start_date_auto_defaults(self):
        sub = create_subscription(self.user)
        self.assertIsNotNone(sub.start_date)

    def test_user_one_to_one_constraint(self):
        create_subscription(self.user)
        with self.assertRaises(Exception):
            create_subscription(self.user)


class TaskModelTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']
        self.user = ctx['user_a']

    def test_creation(self):
        from apps.tasks.models import Task
        task = Task.objects.create(
            title='Test Task', assigned_to=self.profile,
            created_by=self.user, frequency='DAILY',
        )
        self.assertEqual(str(task), 'Test Task')

    def test_default_status(self):
        from apps.tasks.models import Task
        task = Task.objects.create(
            title='Test', assigned_to=self.profile,
            created_by=self.user, frequency='WEEKLY',
        )
        self.assertEqual(task.status, 'PENDING')


class TimesheetEntryModelTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']

    def test_creation(self):
        from apps.tasks.models import TimesheetEntry
        from datetime import date
        entry = TimesheetEntry.objects.create(
            employee=self.profile, week_start_date=date.today(),
        )
        self.assertIn(str(date.today()), str(entry))

    def test_default_status(self):
        from apps.tasks.models import TimesheetEntry
        from datetime import date
        entry = TimesheetEntry.objects.create(
            employee=self.profile, week_start_date=date.today(),
        )
        self.assertEqual(entry.status, 'DRAFT')
