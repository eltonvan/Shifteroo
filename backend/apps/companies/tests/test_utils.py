from datetime import datetime, timedelta
from django.test import TestCase
from apps.companies.utils import validate_shift_compliance, is_valid_clock_out
from .factory import setup_full_test_context


class ValidateShiftComplianceTests(TestCase):

    def test_8_hour_shift_30min_break_is_compliant(self):
        result = validate_shift_compliance(
            datetime(2026, 7, 24, 9, 0),
            datetime(2026, 7, 24, 17, 0),
            30,
        )
        self.assertEqual(result['status'], 'compliant')

    def test_10_hour_shift_is_non_compliant(self):
        result = validate_shift_compliance(
            datetime(2026, 7, 24, 7, 0),
            datetime(2026, 7, 24, 17, 1),
            60,
        )
        self.assertEqual(result['status'], 'non_compliant')
        self.assertTrue(any('uber 10 Stunden' in issue for issue in result['issues']))

    def test_9h_1min_shift_30min_break_is_non_compliant(self):
        result = validate_shift_compliance(
            datetime(2026, 7, 24, 8, 0),
            datetime(2026, 7, 24, 17, 1),
            30,
        )
        self.assertEqual(result['status'], 'non_compliant')
        self.assertTrue(any('45 Minuten' in issue for issue in result['issues']))

    def test_6_hour_shift_15min_break_is_non_compliant(self):
        result = validate_shift_compliance(
            datetime(2026, 7, 24, 9, 0),
            datetime(2026, 7, 24, 15, 0),
            15,
        )
        self.assertEqual(result['status'], 'non_compliant')
        self.assertTrue(any('30 Minuten' in issue for issue in result['issues']))

    def test_5_hour_shift_no_break_is_compliant(self):
        result = validate_shift_compliance(
            datetime(2026, 7, 24, 9, 0),
            datetime(2026, 7, 24, 14, 0),
            0,
        )
        self.assertEqual(result['status'], 'compliant')

    def test_combined_issues_returned(self):
        result = validate_shift_compliance(
            datetime(2026, 7, 24, 7, 0),
            datetime(2026, 7, 24, 18, 0),
            30,
        )
        self.assertEqual(result['status'], 'non_compliant')
        self.assertGreaterEqual(len(result['issues']), 2)


class IsValidClockOutTests(TestCase):

    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']

    def test_8_hour_shift_is_valid(self):
        result = is_valid_clock_out(
            datetime(2026, 7, 24, 9, 0),
            datetime(2026, 7, 24, 17, 0),
            self.profile,
        )
        self.assertTrue(result)

    def test_10_hour_shift_is_invalid(self):
        result = is_valid_clock_out(
            datetime(2026, 7, 24, 7, 0),
            datetime(2026, 7, 24, 17, 1),
            self.profile,
        )
        self.assertFalse(result)

    def test_shift_exceeding_weekly_max_is_invalid(self):
        profile = self.profile
        profile.max_hours_per_week = 8.0
        result = is_valid_clock_out(
            datetime(2026, 7, 24, 9, 0),
            datetime(2026, 7, 24, 18, 0),
            profile,
        )
        self.assertFalse(result)

    def test_shift_within_weekly_max_is_valid(self):
        profile = self.profile
        profile.max_hours_per_week = 40.0
        result = is_valid_clock_out(
            datetime(2026, 7, 24, 9, 0),
            datetime(2026, 7, 24, 17, 0),
            profile,
        )
        self.assertTrue(result)
