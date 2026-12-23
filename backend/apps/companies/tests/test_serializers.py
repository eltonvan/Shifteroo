from datetime import datetime, timedelta
from django.test import TestCase
from rest_framework.exceptions import ValidationError
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory
from apps.companies.serializers import (
    ShiftSerializer, TimeEntrySerializer,
    CompanyEmployeeProfileSerializer,
)
from .factory import (
    setup_full_test_context, create_user, create_company, create_location,
    create_employee_profile, create_time_entry,
)


def as_user(user):
    """Serializer context: relations are only resolvable for a requester."""
    request = Request(APIRequestFactory().post('/'))
    request.user = user
    return {'request': request}


class ShiftSerializerValidationTests(TestCase):
    """ArbZG SS3 (10-hour limit) and SS4 (break requirements)."""

    def setUp(self):
        ctx = setup_full_test_context()
        self.context = as_user(ctx['user_a'])
        self.profile = ctx['profile_a']
        self.location = ctx['location_a']

    def _build_data(self, **overrides):
        data = {
            'employee': self.profile.id,
            'location': self.location.id,
            'start_time': datetime(2026, 7, 24, 9, 0),
            'end_time': datetime(2026, 7, 24, 17, 0),
            'break_minutes': 30,
        }
        data.update(overrides)
        return data

    def test_valid_8_hour_shift_passes(self):
        serializer = ShiftSerializer(context=self.context, data=self._build_data())
        self.assertTrue(serializer.is_valid())

    def test_valid_9_hour_shift_with_45min_break_passes(self):
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 8, 0),
            end_time=datetime(2026, 7, 24, 17, 0),
            break_minutes=45,
        )
        serializer = ShiftSerializer(context=self.context, data=data)
        self.assertTrue(serializer.is_valid())

    def test_6_hour_shift_with_30min_break_passes(self):
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 9, 0),
            end_time=datetime(2026, 7, 24, 15, 0),
            break_minutes=30,
        )
        serializer = ShiftSerializer(context=self.context, data=data)
        self.assertTrue(serializer.is_valid())

    def test_exceeds_10_hours_returns_error(self):
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 7, 0),
            end_time=datetime(2026, 7, 24, 18, 1),
            break_minutes=45,
        )
        serializer = ShiftSerializer(context=self.context, data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('ArbZG', str(serializer.errors))

    def test_break_does_not_count_as_working_time(self):
        # 10h15 present, 45 min break: 9h30 worked.
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 7, 0),
            end_time=datetime(2026, 7, 24, 17, 15),
            break_minutes=45,
        )
        self.assertTrue(ShiftSerializer(context=self.context, data=data).is_valid())

    def test_exactly_six_hours_needs_no_break(self):
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 9, 0),
            end_time=datetime(2026, 7, 24, 15, 0),
            break_minutes=0,
        )
        self.assertTrue(ShiftSerializer(context=self.context, data=data).is_valid())

    def test_shift_over_9h_without_enough_break_returns_error(self):
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 8, 0),
            end_time=datetime(2026, 7, 24, 17, 5),
            break_minutes=30,
        )
        serializer = ShiftSerializer(context=self.context, data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('45 Minuten', str(serializer.errors))

    def test_shift_6_to_9h_without_enough_break_returns_error(self):
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 9, 0),
            end_time=datetime(2026, 7, 24, 15, 30),
            break_minutes=15,
        )
        serializer = ShiftSerializer(context=self.context, data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('30 Minuten', str(serializer.errors))

    def test_end_time_before_start_time_returns_error(self):
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 17, 0),
            end_time=datetime(2026, 7, 24, 9, 0),
        )
        serializer = ShiftSerializer(context=self.context, data=data)
        self.assertFalse(serializer.is_valid())

    def test_missing_required_fields_returns_error(self):
        serializer = ShiftSerializer(context=self.context, data={'break_minutes': 0})
        self.assertFalse(serializer.is_valid())

    def test_exactly_10_hour_shift_passes(self):
        """10 hours is the boundary - not > 10 so should pass."""
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 7, 0),
            end_time=datetime(2026, 7, 24, 17, 0),
            break_minutes=60,
        )
        serializer = ShiftSerializer(context=self.context, data=data)
        self.assertTrue(serializer.is_valid())

    def test_9h_1min_shift_requires_45min_break(self):
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 8, 0),
            end_time=datetime(2026, 7, 24, 17, 1),
            break_minutes=30,
        )
        serializer = ShiftSerializer(context=self.context, data=data)
        self.assertFalse(serializer.is_valid())

    def test_5h_59min_shift_no_break_required(self):
        """Shifts under 6 hours don't need breaks per ArbZG SS4."""
        data = self._build_data(
            start_time=datetime(2026, 7, 24, 9, 0),
            end_time=datetime(2026, 7, 24, 14, 59),
            break_minutes=0,
        )
        serializer = ShiftSerializer(context=self.context, data=data)
        self.assertTrue(serializer.is_valid())


class TimeEntrySerializerValidationTests(TestCase):
    """ArbZG SS3 (10-hour daily) and SS5 (11-hour rest)."""

    def setUp(self):
        ctx = setup_full_test_context()
        self.context = as_user(ctx['user_a'])
        self.profile = ctx['profile_a']

    def test_valid_time_entry_passes(self):
        serializer = TimeEntrySerializer(context=self.context, data={
            'reason': 'test',
            'employee': self.profile.id,
            'clock_in': datetime(2026, 7, 24, 9, 0),
            'clock_out': datetime(2026, 7, 24, 17, 0),
        })
        self.assertTrue(serializer.is_valid())

    def test_exceeds_10_hours_returns_error(self):
        serializer = TimeEntrySerializer(context=self.context, data={
            'reason': 'test',
            'employee': self.profile.id,
            'clock_in': datetime(2026, 7, 24, 7, 0),
            'clock_out': datetime(2026, 7, 24, 17, 1),
        })
        self.assertFalse(serializer.is_valid())
        self.assertIn('10.0 Stunden', str(serializer.errors))

    def test_clock_out_before_clock_in_returns_error(self):
        serializer = TimeEntrySerializer(context=self.context, data={
            'reason': 'test',
            'employee': self.profile.id,
            'clock_in': datetime(2026, 7, 24, 17, 0),
            'clock_out': datetime(2026, 7, 24, 9, 0),
        })
        self.assertFalse(serializer.is_valid())

    def test_clock_in_without_clock_out_passes(self):
        serializer = TimeEntrySerializer(context=self.context, data={
            'reason': 'test',
            'employee': self.profile.id,
            'clock_in': datetime(2026, 7, 24, 9, 0),
        })
        self.assertTrue(serializer.is_valid())

    def test_eleven_hour_rest_period_enforced(self):
        """ArbZG SS5: 11 hours rest between shifts."""
        # Create a previous time entry that ended 10 hours ago
        prev_clock_out = datetime(2026, 7, 23, 22, 0)
        create_time_entry(self.profile, clock_out=prev_clock_out)

        # New entry starts only 10 hours later - violates 11-hour rest
        serializer = TimeEntrySerializer(context=self.context, data={
            'reason': 'test',
            'employee': self.profile.id,
            'clock_in': datetime(2026, 7, 24, 8, 0),
        })
        self.assertFalse(serializer.is_valid())
        self.assertIn('11.0 Stunden', str(serializer.errors))

    def test_11h_rest_boundary_works(self):
        """Exactly 11 hours after previous shift should pass."""
        prev_clock_out = datetime(2026, 7, 23, 21, 0)
        create_time_entry(self.profile, clock_out=prev_clock_out)

        serializer = TimeEntrySerializer(context=self.context, data={
            'reason': 'test',
            'employee': self.profile.id,
            'clock_in': datetime(2026, 7, 24, 8, 0),
        })
        self.assertTrue(serializer.is_valid())

    def test_second_open_entry_is_rejected(self):
        """Two running entries would make every report double count."""
        create_time_entry(self.profile, clock_out=None)  # still clocked in

        serializer = TimeEntrySerializer(context=self.context, data={
            'reason': 'test',
            'employee': self.profile.id,
            'clock_in': datetime(2026, 7, 24, 8, 0),
        })
        self.assertFalse(serializer.is_valid())

    def test_overlapping_entry_is_rejected(self):
        create_time_entry(self.profile, clock_in=datetime(2026, 7, 24, 8, 0), clock_out=datetime(2026, 7, 24, 12, 0))
        for start, end in [(datetime(2026, 7, 24, 11, 0), datetime(2026, 7, 24, 15, 0)),
                           (datetime(2026, 7, 24, 6, 0), datetime(2026, 7, 24, 9, 0)),
                           (datetime(2026, 7, 24, 9, 0), datetime(2026, 7, 24, 10, 0))]:
            serializer = TimeEntrySerializer(context=self.context, data={
                'reason': 'test', 'employee': self.profile.id, 'clock_in': start, 'clock_out': end})
            self.assertFalse(serializer.is_valid(), (start, end))

    def test_entry_on_the_next_day_is_fine(self):
        create_time_entry(self.profile, clock_in=datetime(2026, 7, 24, 8, 0), clock_out=datetime(2026, 7, 24, 12, 0))
        serializer = TimeEntrySerializer(context=self.context, data={
            'reason': 'test', 'employee': self.profile.id,
            'clock_in': datetime(2026, 7, 25, 8, 0), 'clock_out': datetime(2026, 7, 25, 12, 0)})
        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_missing_clock_in_returns_error(self):
        serializer = TimeEntrySerializer(context=self.context, data={'employee': self.profile.id})
        self.assertFalse(serializer.is_valid())


class WageValidationTests(TestCase):
    """MiLoG minimum wage check."""

    def setUp(self):
        ctx = setup_full_test_context()
        self.context = as_user(ctx['user_a'])
        self.company = ctx['company_a']
        self.location = ctx['location_a']
        self.user = ctx['user_a']

    def test_wage_above_minimum_passes(self):
        serializer = CompanyEmployeeProfileSerializer(context=self.context, data={
            'user_id': self.user.id,
            'company': self.company.id,
            'location': self.location.id,
            'contract_type': 'FULL_TIME',
            'hourly_wage': 15.00,
            'max_hours_per_week': 40.0,
        })
        self.assertTrue(serializer.is_valid())

    def test_wage_below_minimum_returns_error(self):
        serializer = CompanyEmployeeProfileSerializer(context=self.context, data={
            'user_id': self.user.id,
            'company': self.company.id,
            'location': self.location.id,
            'contract_type': 'FULL_TIME',
            'hourly_wage': 10.00,
            'max_hours_per_week': 40.0,
        })
        self.assertFalse(serializer.is_valid())
        self.assertIn('Mindestlohn', str(serializer.errors))

    def test_wage_at_minimum_boundary_passes(self):
        serializer = CompanyEmployeeProfileSerializer(context=self.context, data={
            'user_id': self.user.id,
            'company': self.company.id,
            'location': self.location.id,
            'contract_type': 'FULL_TIME',
            'hourly_wage': 14.60,
            'max_hours_per_week': 40.0,
        })
        self.assertTrue(serializer.is_valid())
