from datetime import datetime, timedelta, timezone as tz

from django.test import TestCase
from rest_framework import status

from apps.companies.models import TimeEntry
from apps.companies.rules import find_violations, required_break_minutes, worked_hours
from .factory import api_client, create_time_entry, setup_full_test_context, setup_role_context


def at(day, hour, minute=0):
    return datetime(2026, 7, day, hour, minute, tzinfo=tz.utc)


class BreakRuleTests(TestCase):
    def test_break_is_needed_only_beyond_six_and_nine_hours(self):
        start = at(1, 8)
        self.assertEqual(required_break_minutes(start, start + timedelta(hours=6)), 0)
        self.assertEqual(required_break_minutes(start, start + timedelta(hours=6, minutes=1)), 30)
        self.assertEqual(required_break_minutes(start, start + timedelta(hours=9)), 30)
        self.assertEqual(required_break_minutes(start, start + timedelta(hours=9, minutes=1)), 45)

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

    def test_voided_entries_are_ignored(self):
        entry = create_time_entry(self.emp, at(1, 4), at(1, 20))
        TimeEntry.objects.filter(pk=entry.pk).update(is_void=True)
        self.assertEqual(self.found(), [])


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
