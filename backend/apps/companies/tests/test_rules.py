from datetime import date, datetime, timedelta, timezone as tz

from django.test import TestCase
from rest_framework import status

from apps.companies.models import CompanyEmployeeProfile, TimeEntry
from apps.companies.punches import apply_punch
from apps.companies.rules import find_violations, required_break_minutes, worked_hours
from config.compliance import minijob_limit, minimum_wage
from .factory import api_client, create_time_entry, setup_full_test_context, setup_role_context


def at(day, hour, minute=0):
    return datetime(2026, 7, day, hour, minute, tzinfo=tz.utc)


class BreakRuleTests(TestCase):
    def test_break_is_needed_only_beyond_six_and_nine_hours(self):
        for worked, needed in ((6, 0), (6.01, 30), (9, 30), (9.01, 45)):
            self.assertEqual(required_break_minutes(worked), needed, worked)

    def test_working_time_excludes_the_break(self):
        self.assertEqual(float(worked_hours(at(1, 7), at(1, 17, 15), 45)), 9.5)


class ViolationTests(TestCase):
    def setUp(self):
        self.ctx = setup_full_test_context()
        self.emp = self.ctx['profile_a']

    def found(self):
        entries = TimeEntry.objects.select_related('employee__user')
        return find_violations(entries)

    def test_daily_limit_counts_all_entries_of_the_day(self):
        create_time_entry(self.emp, at(1, 4), at(1, 10), break_minutes=0)
        create_time_entry(self.emp, at(1, 11), at(1, 16, 30), break_minutes=0)  # 6h + 5.5h
        self.assertEqual([v['type'] for v in self.found()].count('daily_hours'), 1)

    def test_break_taken_inside_the_limit_is_fine(self):
        create_time_entry(self.emp, at(1, 7), at(1, 17, 15), break_minutes=45)
        self.assertEqual(self.found(), [])

    def test_rest_is_measured_from_the_previous_entry(self):
        create_time_entry(self.emp, at(1, 8), at(1, 12))
        create_time_entry(self.emp, at(3, 8), at(3, 12))
        # A forgotten shift added later must not be compared with the newest entry.
        create_time_entry(self.emp, at(2, 8), at(2, 12))
        self.assertEqual([v for v in self.found() if v['type'] == 'rest_period'], [])

    def test_short_rest_is_reported(self):
        create_time_entry(self.emp, at(1, 12), at(1, 20), break_minutes=30)
        create_time_entry(self.emp, at(2, 4), at(2, 8))
        self.assertEqual([v['type'] for v in self.found()], ['rest_period'])

    def test_date_is_the_local_one(self):
        # 22:30 UTC is already the next day in Berlin.
        create_time_entry(self.emp, at(1, 22, 30), at(2, 5), break_minutes=0)
        dates = {v['date'] for v in self.found()}
        self.assertEqual(dates, {'2026-07-02'})

    def test_nine_hours_of_work_need_only_30_minutes(self):
        create_time_entry(self.emp, at(1, 8), at(1, 17, 30), break_minutes=30)
        self.assertEqual(self.found(), [])

    def test_a_split_shift_is_one_day_and_its_gap_a_break(self):
        create_time_entry(self.emp, at(1, 9), at(1, 12, 30))
        create_time_entry(self.emp, at(1, 15, 30), at(1, 20))
        self.assertEqual(self.found(), [])

    def test_a_few_minutes_between_two_entries_are_no_break(self):
        create_time_entry(self.emp, at(1, 8), at(1, 12))
        create_time_entry(self.emp, at(1, 12, 5), at(1, 16, 5))
        self.assertEqual([v['type'] for v in self.found()], ['break_deficit'])

    def test_a_gap_later_does_not_excuse_seven_hours_without_a_break(self):
        create_time_entry(self.emp, at(1, 6), at(1, 13))
        create_time_entry(self.emp, at(1, 17), at(1, 18))
        self.assertEqual([v['violation'] for v in self.found()], ['Mehr als 6 Stunden am Stück ohne Pause'])

    def test_rest_before_the_first_day_of_a_report_is_checked(self):
        create_time_entry(self.emp, at(1, 12), at(1, 20), break_minutes=30)
        create_time_entry(self.emp, at(2, 4), at(2, 8))
        api = api_client(self.ctx['user_a'])
        url = '/api/reports/compliance-violations/?start_date=2026-07-02&end_date=2026-07-02'
        self.assertEqual([v['type'] for v in api.get(url).data['violations']], ['rest_period'])

    def test_voided_entries_are_ignored(self):
        entry = create_time_entry(self.emp, at(1, 4), at(1, 20))
        TimeEntry.objects.filter(pk=entry.pk).update(is_void=True)
        self.assertEqual(self.found(), [])


class LegalAmountTests(TestCase):
    def test_amounts_follow_the_date(self):
        self.assertEqual([str(minimum_wage(date(y, m, 1))) for y, m in ((2026, 12), (2027, 1))], ['13.90', '14.60'])
        self.assertEqual([str(minijob_limit(date(y, m, 1))) for y, m in ((2026, 12), (2027, 1))], ['603.00', '633.00'])

    def test_somebody_switched_to_minijob_gets_the_legal_limit(self):
        ctx = setup_role_context()
        api = api_client(ctx['owner'])
        created = api.post('/api/employees/invite/', {
            'email': 'n@example.com', 'first_name': 'N', 'last_name': 'X', 'contract_type': 'PART_TIME'}, format='json')
        url = f"/api/employees/{created.data['employee']['id']}/"
        self.assertEqual(api.patch(url, {'contract_type': 'MINIJOB'}, format='json').status_code, 200)
        profile = CompanyEmployeeProfile.objects.get(user__email='n@example.com')
        profile.must_change_password = False
        profile.save()
        cap = api_client(profile).get('/api/me/overview/').data['stats']['minijob']['cap']
        self.assertEqual(cap, float(minijob_limit()))

    def test_a_stored_wage_below_a_new_minimum_does_not_block_other_changes(self):
        ctx = setup_role_context()
        CompanyEmployeeProfile.objects.filter(pk=ctx['emp1'].pk).update(hourly_wage=10)
        api, url = api_client(ctx['owner']), f"/api/employees/{ctx['emp1'].pk}/"
        self.assertEqual(api.patch(url, {'hourly_wage': '10.00', 'pin': '482913'}, format='json').status_code, 200)
        self.assertEqual(api.patch(url, {'hourly_wage': '10.50'}, format='json').status_code, 400)


class SavingTests(TestCase):
    """Real working time can always be recorded; broken rules are reported."""

    def setUp(self):
        self.ctx = setup_role_context()
        self.emp = self.ctx['emp1']
        self.api = api_client(self.ctx['owner'])

    def add(self, start, end, break_minutes=0):
        return self.api.post('/api/timeentries/', {
            'employee': self.emp.id, 'clock_in': start.isoformat(), 'clock_out': end.isoformat(),
            'break_minutes': break_minutes, 'reason': 'vergessen'}, format='json')

    def test_a_day_over_ten_hours_is_saved_with_a_warning(self):
        response = self.add(at(1, 6), at(1, 17, 30), 45)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['warnings'], ['Tageshöchstarbeitszeit: 10,8 Std. > 10 Std.'])

    def test_the_second_half_of_a_split_shift_is_saved(self):
        self.add(at(1, 9), at(1, 12))
        response = self.add(at(1, 15), at(1, 20))
        self.assertEqual((response.status_code, response.data['warnings']), (201, []))

    def test_short_rest_is_a_warning(self):
        self.add(at(1, 12), at(1, 20), 30)
        response = self.add(at(2, 4), at(2, 8))
        self.assertEqual(response.status_code, 201)
        self.assertIn('Ruhezeit', response.data['warnings'][0])

    def test_impossible_times_are_refused(self):
        self.assertEqual(self.add(at(1, 6), at(2, 7)).status_code, 400)
        self.assertEqual(self.add(at(1, 6), at(1, 7), 60).status_code, 400)

    def test_running_time_cannot_be_approved(self):
        entry = create_time_entry(self.emp, at(1, 6))
        url = f'/api/timeentries/{entry.id}/'
        self.assertEqual(self.api.patch(url, {'status': 'APPROVED'}, format='json').status_code, 400)
        self.assertEqual(self.api.patch(url, {'status': 'FLAGGED'}, format='json').status_code, 200)

    def test_clocking_out_ends_an_older_approval(self):
        entry = create_time_entry(self.emp, at(1, 6), status='APPROVED')
        apply_punch(self.emp, 'OUT', at(1, 10), 0, {})
        entry.refresh_from_db()
        self.assertEqual(entry.status, 'PENDING')

    def test_a_late_punch_over_booked_time_is_flagged_and_cannot_be_approved(self):
        create_time_entry(self.emp, at(1, 10), at(1, 12))
        apply_punch(self.emp, 'IN', at(1, 8), 0, {})
        entry = apply_punch(self.emp, 'OUT', at(1, 14), 0, {})
        self.assertEqual(entry.status, 'FLAGGED')
        self.assertEqual(self.api.patch(f'/api/timeentries/{entry.id}/', {'status': 'APPROVED'}, format='json').status_code, 400)

    def test_two_shifts_on_one_day_may_not_exceed_ten_hours(self):
        def plan(start, end, pause=0):
            return self.api.post('/api/shifts/', {
                'employee': self.emp.id, 'location': self.emp.location_id, 'break_minutes': pause,
                'start_time': start.isoformat(), 'end_time': end.isoformat()}, format='json')
        self.assertEqual(plan(at(1, 6), at(1, 14), 30).status_code, 201)
        self.assertEqual(plan(at(1, 16), at(1, 20)).status_code, 400)
        self.assertEqual(plan(at(1, 16), at(1, 18)).status_code, 201)
        response = plan(at(2, 3), at(2, 7))
        self.assertEqual(response.status_code, 201)
        self.assertIn('Ruhezeit', response.data['warnings'][0])


class PayrollTests(TestCase):
    url = '/api/reports/timesheet-export/?start_date=2026-07-01&end_date=2026-07-31'

    def test_only_approved_time_is_paid_and_the_rest_is_pointed_out(self):
        ctx = setup_role_context()
        create_time_entry(ctx['emp1'], at(1, 8), at(1, 12), status='APPROVED')
        create_time_entry(ctx['emp1'], at(2, 8), at(3, 7), status='FLAGGED')
        create_time_entry(ctx['emp2'], at(2, 8))
        api = api_client(ctx['owner'])
        data = api.get(self.url).data
        self.assertEqual([(r['total_hours'], r['gross_wages_eur'], r['unapproved_entries']) for r in data['employees']],
                         [(4.0, '60.00', 1), (0.0, '0.00', 1)])
        self.assertEqual(data['unapproved_entries'], 2)
        self.assertEqual(api.get(self.url + '&include_open=1').data['employees'][0]['total_hours'], 27.0)


class MinijobReportTests(TestCase):
    def test_uses_each_persons_own_cap(self):
        ctx = setup_role_context()
        emp = ctx['emp1']
        emp.contract_type, emp.minijob_monthly_cap, emp.hourly_wage = 'MINIJOB', 100, 10
        emp.save()
        from django.utils import timezone
        now = timezone.now().replace(hour=8, minute=0)
        create_time_entry(emp, now, now + timedelta(hours=5), break_minutes=0)  # 50 EUR of 100
        response = api_client(ctx['owner'].user).get('/api/reports/minijob-status/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        row = next(r for r in response.json() if r['employee_id'] == emp.id)
        self.assertEqual(row['monthly_limit_eur'], '100.00')
        self.assertEqual(row['progress_percent'], 50.0)
