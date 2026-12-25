"""Role permissions and company isolation."""
from datetime import timedelta

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authentication.models import AuthToken
from apps.companies.models import (
    CompanyEmployeeProfile, Location, Shift, TimeEntry, TimeEntryCorrection, Company,
)
from apps.tasks.models import Task, TaskTemplate, TaskAssignment, TaskAssignmentItem
from .factory import (
    setup_role_context, api_client, create_time_entry, create_shift, create_user,
    create_kiosk_device, create_pairing_code,
)


class RoleTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.__dict__.update(setup_role_context())
        start = (timezone.now() - timedelta(days=3)).replace(hour=8, minute=0, second=0, microsecond=0)
        for key in ('owner', 'sup', 'emp1', 'emp2', 'owner_b'):
            setattr(self, f'entry_{key}', create_time_entry(
                getattr(self, key), clock_in=start, clock_out=start + timedelta(hours=5)))
        self.as_owner = api_client(self.owner.user)
        self.as_sup = api_client(self.sup.user)
        self.as_emp = api_client(self.emp1.user)

    def ids(self, response):
        self.assertEqual(response.status_code, 200, getattr(response, 'data', None))
        return {row['id'] for row in response.data['results']}

    def status(self, expected, client, method, url, data=None):
        response = getattr(client, method)(url, data, format='json')
        self.assertEqual(response.status_code, expected,
                         f'{method} {url} {data}: {getattr(response, "data", None)}')
        return response


class EmployeeProfileRoleTests(RoleTestCase):
    def test_employee_cannot_promote_or_pay_themselves(self):
        self.status(403, self.as_emp, 'patch', f'/api/employees/{self.emp1.id}/',
                    {'role': 'OWNER', 'hourly_wage': '99.00'})
        self.emp1.refresh_from_db()
        self.assertEqual(self.emp1.role, 'EMPLOYEE')

    def test_employee_sees_only_self_with_own_wage(self):
        response = self.as_emp.get('/api/employees/')
        self.assertEqual(self.ids(response), {self.emp1.id})
        self.assertIn('hourly_wage', response.data['results'][0])

    def test_supervisor_sees_own_location_without_wages(self):
        response = self.as_sup.get('/api/employees/')
        self.assertEqual(self.ids(response), {self.owner.id, self.sup.id, self.emp1.id})
        for row in response.data['results']:
            if row['id'] != self.sup.id:
                self.assertNotIn('hourly_wage', row)
                self.assertNotIn('minijob_monthly_cap', row)

    def test_supervisor_may_only_set_pins_of_employees(self):
        self.status(200, self.as_sup, 'patch', f'/api/employees/{self.emp1.id}/', {'pin': '432100'})
        self.status(403, self.as_sup, 'patch', f'/api/employees/{self.emp1.id}/', {'hourly_wage': '20.00'})
        self.status(403, self.as_sup, 'patch', f'/api/employees/{self.owner.id}/', {'pin': '432200'})
        self.status(404, self.as_sup, 'patch', f'/api/employees/{self.emp2.id}/', {'pin': '432300'})

    def test_nobody_changes_own_role(self):
        self.status(403, self.as_owner, 'patch', f'/api/employees/{self.owner.id}/', {'role': 'EMPLOYEE'})

    def test_company_and_user_cannot_be_reassigned(self):
        stranger = create_user(username='stranger')
        self.as_owner.patch(f'/api/employees/{self.emp1.id}/', {'company': self.company_b.id}, format='json')
        self.status(400, self.as_owner, 'patch', f'/api/employees/{self.emp1.id}/', {'user_id': stranger.id})
        self.status(400, self.as_owner, 'patch', f'/api/employees/{self.emp1.id}/', {'location': self.b1.id})
        self.emp1.refresh_from_db()
        self.assertEqual(self.emp1.company, self.company_a)

    def test_pin_must_be_unique_within_company(self):
        self.status(200, self.as_owner, 'patch', f'/api/employees/{self.emp1.id}/', {'pin': '111111'})
        self.status(400, self.as_owner, 'patch', f'/api/employees/{self.emp2.id}/', {'pin': '111111'})

    def test_no_delete_only_deactivate(self):
        self.status(405, self.as_owner, 'delete', f'/api/employees/{self.emp1.id}/')
        self.status(403, self.as_sup, 'post', f'/api/employees/{self.emp1.id}/deactivate/')
        self.status(403, self.as_owner, 'post', f'/api/employees/{self.owner.id}/deactivate/')
        self.status(200, self.as_owner, 'post', f'/api/employees/{self.emp1.id}/deactivate/')
        self.emp1.user.refresh_from_db()
        self.assertFalse(self.emp1.user.is_active)
        self.assertTrue(TimeEntry.objects.filter(pk=self.entry_emp1.pk).exists())


class InviteTests(RoleTestCase):
    payload = {'email': 'new@example.com', 'first_name': 'N', 'last_name': 'E', 'contract_type': 'PART_TIME'}

    def test_supervisor_invites_employee_to_own_location(self):
        response = self.status(201, self.as_sup, 'post', '/api/employees/invite/', self.payload)
        self.assertNotIn('hourly_wage', response.data['employee'])
        profile = CompanyEmployeeProfile.objects.get(pk=response.data['employee']['id'])
        self.assertEqual((profile.role, profile.location, profile.company), ('EMPLOYEE', self.a1, self.company_a))
        self.assertTrue(profile.must_change_password)
        self.assertTrue(profile.user.check_password(response.data['one_time_password']))

    def test_supervisor_cannot_set_role_wage_or_other_location(self):
        for extra in ({'role': 'OWNER'}, {'hourly_wage': '30.00'}):
            self.status(403, self.as_sup, 'post', '/api/employees/invite/', {**self.payload, **extra})
        self.status(400, self.as_sup, 'post', '/api/employees/invite/', {**self.payload, 'location': self.a2.id})

    def test_employee_cannot_invite(self):
        self.status(403, self.as_emp, 'post', '/api/employees/invite/', self.payload)

    def test_plain_create_is_gone(self):
        self.status(405, self.as_owner, 'post', '/api/employees/', {})

    def test_invited_user_must_change_password_first(self):
        response = self.status(201, self.as_owner, 'post', '/api/employees/invite/',
                               {**self.payload, 'location': self.a1.id})
        profile = CompanyEmployeeProfile.objects.get(pk=response.data['employee']['id'])
        client = api_client(profile.user)
        self.status(403, client, 'get', '/api/shifts/')
        self.assertTrue(client.get('/api/auth/user/').data['membership']['must_change_password'])
        self.status(200, client, 'post', '/api/auth/force-change-password/',
                    {'new_password': 'Zx9-long-enough', 'new_password_confirm': 'Zx9-long-enough'})
        self.status(200, api_client(profile.user), 'get', '/api/shifts/')

    def test_force_change_is_not_a_way_around_old_password(self):
        self.status(403, self.as_emp, 'post', '/api/auth/force-change-password/',
                    {'new_password': 'Zx9-long-enough', 'new_password_confirm': 'Zx9-long-enough'})


class TimeEntryRoleTests(RoleTestCase):
    def url(self, entry):
        return f'/api/timeentries/{entry.id}/'

    def test_read_scope(self):
        self.assertEqual(self.ids(self.as_emp.get('/api/timeentries/')), {self.entry_emp1.id})
        self.assertEqual(self.ids(self.as_sup.get('/api/timeentries/')),
                         {self.entry_owner.id, self.entry_sup.id, self.entry_emp1.id})
        self.assertEqual(len(self.ids(self.as_owner.get('/api/timeentries/'))), 4)

    def test_employee_cannot_write(self):
        self.status(403, self.as_emp, 'patch', self.url(self.entry_emp1), {'status': 'APPROVED'})
        self.status(403, self.as_emp, 'post', '/api/timeentries/',
                    {'employee': self.emp1.id, 'clock_in': timezone.now().isoformat(), 'reason': 'x'})

    def test_approval(self):
        self.status(403, self.as_sup, 'patch', self.url(self.entry_sup), {'status': 'APPROVED'})
        self.status(200, self.as_sup, 'patch', self.url(self.entry_emp1), {'status': 'APPROVED'})
        self.status(404, self.as_sup, 'patch', self.url(self.entry_emp2), {'status': 'APPROVED'})
        self.status(200, self.as_owner, 'patch', self.url(self.entry_owner), {'status': 'APPROVED'})

    def test_entries_are_never_deleted(self):
        self.status(405, self.as_owner, 'delete', self.url(self.entry_emp1))

    def test_correction_needs_reason_and_is_logged(self):
        new_out = (self.entry_emp1.clock_in + timedelta(hours=4)).isoformat()
        self.status(400, self.as_owner, 'patch', self.url(self.entry_emp1), {'clock_out': new_out})
        self.status(200, self.as_owner, 'patch', self.url(self.entry_emp1), {'status': 'APPROVED'})
        self.assertEqual(TimeEntryCorrection.objects.count(), 0)
        self.status(200, self.as_owner, 'patch', self.url(self.entry_emp1),
                    {'clock_out': new_out, 'reason': 'Forgot to clock out'})
        row = self.as_owner.get('/api/time-corrections/').data['results'][0]
        self.assertEqual(row['reason'], 'Forgot to clock out')
        self.assertEqual(set(row['changes']), {'clock_out'})
        self.entry_emp1.refresh_from_db()
        self.assertEqual(self.entry_emp1.status, 'PENDING')
        self.assertIsNone(self.entry_emp1.approved_by)

    def test_correction_log_scope(self):
        TimeEntryCorrection.objects.create(time_entry=self.entry_emp2, reason='r', changes={})
        self.assertEqual(self.ids(self.as_sup.get('/api/time-corrections/')), set())
        self.assertEqual(self.ids(self.as_emp.get('/api/time-corrections/')), set())
        self.status(405, self.as_owner, 'post', '/api/time-corrections/', {})

    def test_partial_update_reports_a_day_over_the_limit(self):
        response = self.status(200, self.as_owner, 'patch', self.url(self.entry_emp1),
                               {'clock_out': (self.entry_emp1.clock_in + timedelta(hours=20)).isoformat(), 'reason': 'r'})
        self.assertIn('Tageshöchstarbeitszeit', ' '.join(response.data['warnings']))

    def test_entry_cannot_move_to_another_person(self):
        self.status(400, self.as_owner, 'patch', self.url(self.entry_emp1), {'employee': self.emp2.id})


class ShiftAndSetupRoleTests(RoleTestCase):
    def shift(self, employee, location, **kwargs):
        start = timezone.now() + timedelta(days=1)
        return create_shift(employee, location, start_time=start, end_time=start + timedelta(hours=4), **kwargs)

    def test_employee_sees_only_own_published_shifts(self):
        self.shift(self.emp1, self.a1)
        published = self.shift(self.emp1, self.a1, status='PUBLISHED')
        self.shift(self.emp2, self.a2, status='PUBLISHED')
        self.assertEqual(self.ids(self.as_emp.get('/api/shifts/')), {published.id})

    def test_publish_with_status_only(self):
        shift = self.shift(self.emp1, self.a1)
        self.status(403, self.as_emp, 'patch', f'/api/shifts/{shift.id}/', {'status': 'PUBLISHED'})
        self.status(200, self.as_sup, 'patch', f'/api/shifts/{shift.id}/', {'status': 'PUBLISHED'})

    def test_shift_cannot_use_foreign_location(self):
        data = {'employee': self.emp1.id, 'location': self.b1.id, 'break_minutes': 0,
                'start_time': '2027-01-10T08:00:00Z', 'end_time': '2027-01-10T12:00:00Z'}
        self.status(400, self.as_owner, 'post', '/api/shifts/', data)
        self.status(400, self.as_sup, 'post', '/api/shifts/', {**data, 'location': self.a2.id})

    def test_location_is_created_in_own_company(self):
        response = self.status(201, self.as_owner, 'post', '/api/locations/', {
            'company': self.company_b.id, 'name': 'x', 'address': 'x',
            'geofence_radius': 1, 'coordinates': '0,0'})
        self.assertEqual(response.data['company'], self.company_a.id)

    def test_location_rules(self):
        self.status(403, self.as_sup, 'post', '/api/locations/', {})
        self.status(409, self.as_owner, 'delete', f'/api/locations/{self.a2.id}/')
        self.assertTrue(CompanyEmployeeProfile.objects.filter(pk=self.emp2.pk).exists())
        self.assertEqual(self.ids(self.as_emp.get('/api/locations/')), {self.a1.id})

    def test_company_rules(self):
        url = f'/api/companies/{self.company_a.id}/'
        self.status(403, self.as_emp, 'patch', url, {'name': 'x'})
        self.status(405, self.as_owner, 'delete', url)
        self.status(200, self.as_owner, 'patch', url, {'name': 'x'})
        self.assertTrue(Company.objects.filter(pk=self.company_a.pk).exists())

    def test_reports(self):
        for url in ('/api/reports/minijob-status/', '/api/reports/timesheet-export/'):
            self.status(200, self.as_owner, 'get', url)
            self.status(403, self.as_sup, 'get', url)
            self.status(403, self.as_emp, 'get', url)
        self.status(200, self.as_sup, 'get', '/api/reports/compliance-violations/')
        self.status(403, self.as_emp, 'get', '/api/reports/compliance-violations/')

    def test_audit_log_hidden_from_employees(self):
        self.status(403, self.as_emp, 'get', '/api/auditlogs/')

    def test_pairing_and_devices(self):
        self.status(403, self.as_emp, 'get', '/api/pairing-codes/')
        self.status(403, self.as_emp, 'get', '/api/kiosk-devices/')
        self.status(400, self.as_owner, 'post', '/api/pairing-codes/', {'location': self.b1.id})
        code = create_pairing_code(self.company_a, self.a1, self.owner.user)
        self.status(405, self.as_owner, 'patch', f'/api/pairing-codes/{code.id}/', {'used_at': None})
        device = create_kiosk_device(self.company_a, self.a1)
        row = self.as_owner.get('/api/kiosk-devices/').data['results'][0]
        self.assertNotIn('token_hash', row)
        self.status(200, self.as_sup, 'patch', f'/api/kiosk-devices/{device.id}/', {'is_active': False})
        kiosk = APIClient()
        response = kiosk.post('/api/kiosk/identify/', {'pin': '1234'}, format='json',
                              HTTP_X_DEVICE_TOKEN=device.raw_token)
        self.assertIn(response.status_code, (401, 403))

    def test_pin_guessing_is_throttled(self):
        device = create_kiosk_device(self.company_a, self.a1)
        kiosk = APIClient()
        codes = [kiosk.post('/api/kiosk/identify/', {'pin': '0000'},
                            format='json', HTTP_X_DEVICE_TOKEN=device.raw_token).status_code
                 for _ in range(11)]
        self.assertEqual(codes[-1], 429)

    def test_a_shift_change_with_correct_pins_is_not_throttled(self):
        self.emp1.set_pin('482916')
        self.emp1.save()
        kiosk = APIClient(HTTP_X_DEVICE_TOKEN=create_kiosk_device(self.company_a, self.a1).raw_token)
        codes = {kiosk.post('/api/kiosk/identify/', {'pin': '482916'}, format='json').status_code for _ in range(25)}
        self.assertEqual(codes, {200})


class TaskRoleTests(RoleTestCase):
    def test_ticking_off_records_the_time_and_unticking_clears_it(self):
        template = TaskTemplate.objects.create(company=self.company_a, name='m', created_by=self.owner.user)
        self.status(201, self.as_owner, 'post', '/api/task-template-items/', {'template': template.id, 'description': 'd'})
        row = self.status(201, self.as_owner, 'post', '/api/task-assignments/',
                          {'employee_id': self.emp1.id, 'template': template.id}).data
        item = self.as_emp.get('/api/task-assignment-items/').data['results'][0]
        for url in (f"/api/task-assignments/{row['id']}/", f"/api/task-assignment-items/{item['id']}/"):
            self.assertIsNotNone(self.status(200, self.as_emp, 'patch', url, {'is_completed': True}).data['completed_at'])
            self.assertIsNone(self.status(200, self.as_emp, 'patch', url, {'is_completed': False}).data['completed_at'])

    def test_nothing_is_assigned_to_someone_deactivated(self):
        self.status(200, self.as_owner, 'post', f'/api/employees/{self.emp1.id}/deactivate/')
        self.status(400, self.as_owner, 'post', '/api/tasks/',
                    {'title': 't', 'assigned_to_id': self.emp1.id, 'frequency': 'DAILY'})

    def test_employee_may_only_change_status_of_own_task(self):
        task = Task.objects.create(title='t', assigned_to=self.emp1, created_by=self.owner.user, frequency='DAILY')
        other = Task.objects.create(title='o', assigned_to=self.emp2, created_by=self.owner.user, frequency='DAILY')
        self.status(200, self.as_emp, 'patch', f'/api/tasks/{task.id}/', {'status': 'COMPLETED'})
        self.status(403, self.as_emp, 'patch', f'/api/tasks/{task.id}/', {'title': 'x'})
        self.status(404, self.as_emp, 'patch', f'/api/tasks/{other.id}/', {'status': 'COMPLETED'})
        self.status(403, self.as_emp, 'post', '/api/tasks/', {})
        row = self.as_sup.get('/api/tasks/').data['results'][0]
        self.assertNotIn('hourly_wage', row['assigned_to'])

    def test_checklist_items_can_be_added_but_not_across_companies(self):
        mine = TaskTemplate.objects.create(company=self.company_a, name='m', created_by=self.owner.user)
        theirs = TaskTemplate.objects.create(company=self.company_b, name='t', created_by=self.owner_b.user)
        self.status(201, self.as_owner, 'post', '/api/task-template-items/', {'template': mine.id, 'description': 'd'})
        self.status(400, self.as_owner, 'post', '/api/task-template-items/', {'template': theirs.id, 'description': 'd'})
        self.status(400, self.as_owner, 'post', '/api/task-assignments/',
                    {'employee_id': self.emp1.id, 'template': theirs.id})

    def test_employee_ticks_own_items(self):
        assignment = TaskAssignment.objects.create(employee=self.emp1, assigned_by=self.owner.user)
        item = TaskAssignmentItem.objects.create(assignment=assignment, description='d')
        url = f'/api/task-assignment-items/{item.id}/'
        self.status(200, self.as_emp, 'patch', url, {'is_completed': True})
        self.status(403, self.as_emp, 'patch', url, {'description': 'x'})

class OnboardingAndPlatformTests(RoleTestCase):
    payload = {'name': 'Neu GmbH', 'address': 'a', 'tax_id': 'NEU1',
               'location': {'name': 'HQ', 'address': 'a'}}

    def test_new_account_creates_company_once(self):
        client = api_client(create_user(username='founder'))
        self.status(201, client, 'post', '/api/onboarding/company/', self.payload)
        profile = CompanyEmployeeProfile.objects.get(user__username='founder')
        self.assertEqual((profile.role, profile.company.name), ('OWNER', 'Neu GmbH'))
        self.status(409, api_client(profile.user), 'post', '/api/onboarding/company/', self.payload)

    def test_staff_flag_gives_no_api_access(self):
        client = api_client(create_user(username='staffer', is_staff=True))
        self.status(403, client, 'get', '/api/timeentries/')

    def test_superuser_must_name_a_company(self):
        client = api_client(create_user(username='root', is_superuser=True, is_staff=True))
        self.status(403, client, 'get', '/api/timeentries/')
        self.status(200, client, 'get', f'/api/timeentries/?company_id={self.company_a.id}')


class BackfillOwnerTests(RoleTestCase):
    def test_company_without_owner_gets_one(self):
        from importlib import import_module
        from django.apps import apps
        CompanyEmployeeProfile.objects.filter(company=self.company_a).update(role='EMPLOYEE')
        import_module('apps.companies.migrations.0007_backfill_owner_role').backfill_owners(apps, None)
        owners = CompanyEmployeeProfile.objects.filter(company=self.company_a, role='OWNER')
        self.assertEqual([p.id for p in owners], [self.owner.id])


class ReviewFindingTests(RoleTestCase):
    def test_supervisor_cannot_delete_company_wide_templates(self):
        template = TaskTemplate.objects.create(company=self.company_a, name='m', created_by=self.owner.user)
        self.status(403, self.as_sup, 'delete', f'/api/task-templates/{template.id}/')

    def test_supervisor_only_touches_employee_hours(self):
        self.status(403, self.as_sup, 'patch', f'/api/timeentries/{self.entry_owner.id}/', {'status': 'APPROVED'})
        self.status(403, self.as_sup, 'post', '/api/timeentries/',
                    {'employee': self.owner.id, 'clock_in': '2027-01-10T08:00:00Z', 'reason': 'r'})

    def test_pin_guessing_through_the_taken_error_is_limited(self):
        self.status(200, self.as_owner, 'patch', f'/api/employees/{self.owner.id}/', {'pin': '864200'})
        url = f'/api/employees/{self.emp1.id}/'
        for _ in range(5):
            self.status(400, self.as_sup, 'patch', url, {'pin': '864200'})
        self.status(429, self.as_sup, 'patch', url, {'pin': '135700'})

    def test_ordering_cannot_reveal_wages(self):
        CompanyEmployeeProfile.objects.filter(pk=self.emp1.pk).update(hourly_wage=99)
        rows = self.as_sup.get('/api/employees/?ordering=-hourly_wage').data['results']
        self.assertEqual([r['id'] for r in rows], sorted(r['id'] for r in rows))

    def test_shift_with_recorded_time_cannot_be_deleted(self):
        start = timezone.now()
        shift = create_shift(self.emp1, self.a1, start_time=start, end_time=start + timedelta(hours=4))
        TimeEntry.objects.filter(pk=self.entry_emp1.pk).update(shift=shift)
        self.status(409, self.as_sup, 'delete', f'/api/shifts/{shift.id}/')

    def test_supervisor_cannot_undo_a_revocation(self):
        device = create_kiosk_device(self.company_a, self.a1, is_active=False)
        self.status(403, self.as_sup, 'patch', f'/api/kiosk-devices/{device.id}/', {'is_active': True})
        self.status(200, self.as_owner, 'patch', f'/api/kiosk-devices/{device.id}/', {'is_active': True})

    def test_invite_validation(self):
        data = InviteTests.payload
        self.status(403, self.as_sup, 'post', '/api/employees/invite/', {**data, 'max_hours_per_week': 60})
        self.status(400, self.as_owner, 'post', '/api/employees/invite/',
                    {**data, 'location': self.a1.id, 'username': 'we ird@/'})

    def test_bad_query_parameters_are_400(self):
        for url in ('/api/timeentries/compliance/?employee_id=abc',
                    '/api/timeentries/summary/?date_from=x',
                    '/api/reports/compliance-violations/?start_date=x&end_date=y'):
            self.status(400, self.as_owner, 'get', url)

    def test_put_may_repeat_unchangeable_fields(self):
        url = f'/api/timeentries/{self.entry_emp1.id}/'
        data = {'employee': self.emp1.id, 'clock_in': self.entry_emp1.clock_in.isoformat(),
                'clock_out': self.entry_emp1.clock_out.isoformat(), 'break_minutes': 0, 'status': 'APPROVED'}
        self.status(200, self.as_owner, 'put', url, data)
        self.status(400, self.as_owner, 'put', url, {**data, 'employee': self.emp2.id})


class ReportPeriodTests(RoleTestCase):
    def test_current_periods_end_inside_the_period(self):
        from datetime import date
        today = date.today()
        for period in ('this_month', 'this_week'):
            data = self.as_owner.get(f'/api/reports/timesheet-export/?period={period}').data['period']
            self.assertLessEqual(date.fromisoformat(data['from']), today)
            end = date.fromisoformat(data['to'])
            self.assertGreaterEqual(end, today)
            if period == 'this_month':
                self.assertEqual(end.month, today.month)
            else:
                self.assertEqual(end.weekday(), 6)

    def test_minijob_report_counts_this_month(self):
        CompanyEmployeeProfile.objects.filter(pk=self.emp1.pk).update(contract_type='MINIJOB')
        start = timezone.now().replace(day=1, hour=8, minute=0)
        create_time_entry(self.emp1, clock_in=start, clock_out=start + timedelta(hours=3))
        row = self.as_owner.get('/api/reports/minijob-status/?period=this_month').data[0]
        self.assertGreaterEqual(row['hours_this_month'], 3.0)


class ManagerPasswordResetTests(RoleTestCase):
    def url(self, profile):
        return f'/api/employees/{profile.id}/reset-password/'

    def test_owner_resets_an_employee_who_then_signs_in_with_it(self):
        AuthToken.objects.create(user=self.emp1.user)
        password = self.status(200, self.as_owner, 'post', self.url(self.emp1)).data['one_time_password']
        self.emp1.refresh_from_db()
        self.assertTrue(self.emp1.must_change_password)
        self.assertFalse(AuthToken.objects.filter(user=self.emp1.user).exists())
        login = APIClient().post('/api/auth/login/', {'username': self.emp1.user.username, 'password': password}, format='json')
        self.assertEqual(login.status_code, 200)
        self.assertTrue(login.data['must_change_password'])

    def test_supervisor_may_reset_employees_of_their_location_only(self):
        self.status(200, self.as_sup, 'post', self.url(self.emp1))
        self.status(404, self.as_sup, 'post', self.url(self.emp2))      # other location
        self.status(403, self.as_sup, 'post', self.url(self.owner))     # not an employee

    def test_employees_and_other_companies_cannot(self):
        self.status(403, self.as_emp, 'post', self.url(self.emp1))
        self.status(404, api_client(self.owner_b.user), 'post', self.url(self.emp1))

    def test_nobody_resets_themselves_here_or_a_deactivated_account(self):
        self.status(403, self.as_owner, 'post', self.url(self.owner))
        self.status(200, self.as_owner, 'post', f'/api/employees/{self.emp1.id}/deactivate/')
        self.status(400, self.as_owner, 'post', self.url(self.emp1))
