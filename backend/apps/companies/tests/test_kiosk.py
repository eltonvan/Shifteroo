from datetime import timedelta
from django.test import TestCase
from apps.companies.models import TimeEntry
from rest_framework.test import APIClient
from rest_framework import status
from rest_framework.authtoken.models import Token
from django.utils import timezone
from apps.companies.tests.factory import (
    setup_full_test_context, setup_kiosk_test_context,
    create_kiosk_device, create_pairing_code, create_time_entry,
)
from apps.companies.models import KioskDevice, DevicePairingCode


class KioskPairTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.company = ctx['company_a']
        self.location = ctx['location_a']
        self.user = ctx['user_a']
        self.client = APIClient()
        self.pairing_code = create_pairing_code(
            self.company, self.location, self.user,
        )

    def test_pair_success(self):
        response = self.client.post('/api/kiosk/pair/', {
            'code': self.pairing_code.code,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn('device_token', response.data)
        self.assertEqual(response.data['company_name'], self.company.name)
        self.assertEqual(response.data['location_name'], self.location.name)

        code = DevicePairingCode.objects.get(pk=self.pairing_code.pk)
        self.assertIsNotNone(code.used_at)

    def test_pair_with_invalid_code(self):
        response = self.client.post('/api/kiosk/pair/', {
            'code': 'XXXXXX',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_pair_with_expired_code(self):
        expired_code = create_pairing_code(
            self.company, self.location, self.user,
            expires_in_minutes=-1,
        )
        response = self.client.post('/api/kiosk/pair/', {
            'code': expired_code.code,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_pair_with_used_code(self):
        self.pairing_code.used_at = timezone.now()
        self.pairing_code.save(update_fields=['used_at'])
        response = self.client.post('/api/kiosk/pair/', {
            'code': self.pairing_code.code,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class KioskIdentifyTests(TestCase):
    def setUp(self):
        ctx = setup_kiosk_test_context()
        self.device = ctx['device']
        self.device_token = ctx['device_token']
        self.profile = ctx['employee_with_pin']
        self.company_b = ctx['company_b']
        self.location_b = ctx['location_b']
        self.client = APIClient()

    def _headers(self):
        return {'HTTP_X_DEVICE_TOKEN': self.device_token}

    def test_identify_with_correct_pin(self):
        response = self.client.post(
            '/api/kiosk/identify/', {'pin': '1234'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['employee_id'], self.profile.id)
        self.assertEqual(response.data['state'], 'clocked_out')
        self.assertIn('display_name', response.data)

    def test_identify_with_wrong_pin(self):
        response = self.client.post(
            '/api/kiosk/identify/', {'pin': '9999'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_identify_no_device_token(self):
        response = self.client.post(
            '/api/kiosk/identify/', {'pin': '1234'},
            format='json',
        )
        self.assertIn(response.status_code, [401, 403])

    def test_identify_reports_clocked_in(self):
        create_time_entry(self.profile, clock_out=None)
        response = self.client.post(
            '/api/kiosk/identify/', {'pin': '1234'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['state'], 'clocked_in')
        self.assertIsNotNone(response.data['open_entry_id'])

    def test_identify_wrong_company_device(self):
        other_device = create_kiosk_device(self.company_b, self.location_b)
        response = self.client.post(
            '/api/kiosk/identify/', {'pin': '1234'},
            format='json',
            **{'HTTP_X_DEVICE_TOKEN': other_device.device_token},
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class KioskClockInTests(TestCase):
    def setUp(self):
        ctx = setup_kiosk_test_context()
        self.device = ctx['device']
        self.device_token = ctx['device_token']
        self.profile = ctx['employee_with_pin']
        self.profile_b = ctx['profile_b']
        self.client = APIClient()

    def _headers(self):
        return {'HTTP_X_DEVICE_TOKEN': self.device_token}

    def test_clock_in_success(self):
        response = self.client.post(
            '/api/kiosk/clock-in/', {'employee_id': self.profile.id, 'pin': '1234'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn('clock_in', response.data)
        self.assertIsNone(response.data['clock_out'])
        self.assertEqual(response.data['status'], 'PENDING')

    def test_clock_in_twice_returns_400(self):
        self.client.post(
            '/api/kiosk/clock-in/', {'employee_id': self.profile.id, 'pin': '1234'},
            format='json', **self._headers(),
        )
        response = self.client.post(
            '/api/kiosk/clock-in/', {'employee_id': self.profile.id, 'pin': '1234'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_clock_in_for_nonexistent_employee(self):
        response = self.client.post(
            '/api/kiosk/clock-in/', {'employee_id': 99999, 'pin': '1234'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_clock_in_employee_from_wrong_company(self):
        response = self.client.post(
            '/api/kiosk/clock-in/', {'employee_id': self.profile_b.id, 'pin': '1234'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_clock_in_without_device_token(self):
        response = self.client.post(
            '/api/kiosk/clock-in/', {'employee_id': self.profile.id, 'pin': '1234'},
            format='json',
        )
        self.assertIn(response.status_code, [401, 403])


class KioskClockOutTests(TestCase):
    def setUp(self):
        ctx = setup_kiosk_test_context()
        self.device = ctx['device']
        self.device_token = ctx['device_token']
        self.profile = ctx['employee_with_pin']
        self.profile_b = ctx['profile_b']
        self.client = APIClient()
        self.client.post(
            '/api/kiosk/clock-in/', {'employee_id': self.profile.id, 'pin': '1234'},
            format='json',
            **{'HTTP_X_DEVICE_TOKEN': self.device_token},
        )

    def _headers(self):
        return {'HTTP_X_DEVICE_TOKEN': self.device_token}

    def test_clock_out_success(self):
        response = self.client.post(
            '/api/kiosk/clock-out/', {'employee_id': self.profile.id, 'pin': '1234'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(response.data['clock_out'])

    def test_clock_out_without_open_entry(self):
        self.client.post(
            '/api/kiosk/clock-out/', {'employee_id': self.profile.id, 'pin': '1234'},
            format='json', **self._headers(),
        )
        response = self.client.post(
            '/api/kiosk/clock-out/', {'employee_id': self.profile.id, 'pin': '1234'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_clock_out_wrong_company_employee(self):
        response = self.client.post(
            '/api/kiosk/clock-out/', {'employee_id': self.profile_b.id, 'pin': '1234'},
            format='json', **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class KioskInactiveDeviceTests(TestCase):
    def setUp(self):
        ctx = setup_kiosk_test_context()
        ctx['device'].is_active = False
        ctx['device'].save(update_fields=['is_active'])
        self.device_token = ctx['device_token']
        self.profile = ctx['employee_with_pin']
        self.client = APIClient()

    def test_inactive_device_cannot_identify(self):
        response = self.client.post(
            '/api/kiosk/identify/', {'pin': '1234'},
            format='json',
            **{'HTTP_X_DEVICE_TOKEN': self.device_token},
        )
        self.assertIn(response.status_code, [401, 403])

    def test_inactive_device_cannot_clock_in(self):
        response = self.client.post(
            '/api/kiosk/clock-in/', {'employee_id': self.profile.id, 'pin': '1234'},
            format='json',
            **{'HTTP_X_DEVICE_TOKEN': self.device_token},
        )
        self.assertIn(response.status_code, [401, 403])


class EmployeePinViaApiTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']
        self.user = ctx['user_a']
        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    def test_set_pin_via_api(self):
        url = f'/api/employees/{self.profile.id}/'
        response = self.client.patch(url, {'pin': '5678'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.profile.refresh_from_db()
        self.assertTrue(self.profile.check_pin('5678'))

    def test_clear_pin_via_api(self):
        self.profile.set_pin('1234')
        self.profile.save(update_fields=['pin_hash', 'pin_lookup', 'pin_offline', 'pin_set_at'])

        url = f'/api/employees/{self.profile.id}/'
        response = self.client.patch(url, {'pin': ''}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.pin_hash, '')
        self.assertIsNone(self.profile.pin_set_at)

    def test_set_invalid_pin_returns_400(self):
        url = f'/api/employees/{self.profile.id}/'
        response = self.client.patch(url, {'pin': 'abc'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_pin_not_returned_in_response(self):
        url = f'/api/employees/{self.profile.id}/'
        response = self.client.patch(url, {'pin': '9876'}, format='json')
        self.assertNotIn('pin', response.data)


class PairingCodeViaApiTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.company = ctx['company_a']
        self.location = ctx['location_a']
        self.user = ctx['user_a']
        self.company_b = ctx['company_b']
        self.location_b = ctx['location_b']
        self.user_b = ctx['user_b']
        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    def test_create_pairing_code(self):
        response = self.client.post('/api/pairing-codes/', {
            'location': self.location.id,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn('code', response.data)
        self.assertEqual(len(response.data['code']), 6)
        self.assertTrue(response.data['is_valid'])

    def test_list_pairing_codes(self):
        create_pairing_code(self.company, self.location, self.user)
        response = self.client.get('/api/pairing-codes/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('results', response.data)

    def test_pairing_codes_scoped_to_company(self):
        code_b = create_pairing_code(self.company_b, self.location_b, self.user_b)
        response = self.client.get('/api/pairing-codes/')
        self.assertEqual(response.data['count'], 0)


class KioskDeviceListTests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.company = ctx['company_a']
        self.location = ctx['location_a']
        self.user = ctx['user_a']
        self.company_b = ctx['company_b']
        self.location_b = ctx['location_b']
        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')
        self.device = create_kiosk_device(self.company, self.location)

    def test_list_devices(self):
        response = self.client.get('/api/kiosk-devices/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('results', response.data)

    def test_devices_scoped_to_company(self):
        other_device = create_kiosk_device(self.company_b, self.location_b)
        response = self.client.get('/api/kiosk-devices/')
        ids = [d['id'] for d in response.data['results']]
        self.assertIn(self.device.id, ids)
        self.assertNotIn(other_device.id, ids)


class KioskBreakTests(TestCase):
    def setUp(self):
        ctx = setup_kiosk_test_context()
        self.profile = ctx['employee_with_pin']
        self.headers = {'HTTP_X_DEVICE_TOKEN': ctx['device_token']}
        self.client = APIClient()
        self.entry = TimeEntry.objects.create(
            employee=self.profile, clock_in=timezone.now() - timedelta(hours=7),
        )

    def _clock_out(self, **extra):
        return self.client.post(
            '/api/kiosk/clock-out/', {'employee_id': self.profile.id, 'pin': '1234', **extra},
            format='json', **self.headers,
        )

    def test_break_is_recorded(self):
        response = self._clock_out(break_minutes=30)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.entry.refresh_from_db()
        self.assertEqual(self.entry.break_minutes, 30)

    def test_negative_break_is_rejected(self):
        self.assertEqual(self._clock_out(break_minutes=-5).status_code, status.HTTP_400_BAD_REQUEST)

    def test_break_longer_than_work_is_rejected_and_entry_stays_open(self):
        self.assertEqual(self._clock_out(break_minutes=480).status_code, status.HTTP_400_BAD_REQUEST)
        self.entry.refresh_from_db()
        self.assertIsNone(self.entry.clock_out)


class KioskCorsTests(TestCase):
    def test_browser_may_send_the_device_token(self):
        response = APIClient().options(
            '/api/kiosk/identify/',
            HTTP_ORIGIN='http://localhost:5173',
            HTTP_ACCESS_CONTROL_REQUEST_METHOD='POST',
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS='content-type,x-device-token',
        )
        self.assertIn('x-device-token', response['access-control-allow-headers'])
