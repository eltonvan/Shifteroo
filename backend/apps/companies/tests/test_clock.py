import uuid
from datetime import timedelta
from importlib import import_module

from django.apps import apps
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.companies.models import KioskDevice, KioskPunch, Shift, TimeEntry, offline_pin_verifier
from apps.companies.pagination import Pages
from apps.companies.tests.factory import api_client, create_kiosk_device, setup_role_context


class ClockTestCase(TestCase):
    def setUp(self):
        self.ctx = setup_role_context()
        self.emp = self.ctx['emp1']
        self.emp.set_pin('4321')
        self.emp.save()
        self.device = create_kiosk_device(self.ctx['company_a'], self.ctx['a1'])
        self.kiosk = APIClient(HTTP_X_DEVICE_TOKEN=self.device.raw_token)

    def punch(self, action, ago=timedelta(0), employee=None, client_id=None, **extra):
        return {
            'client_id': client_id or str(uuid.uuid4()), 'action': action,
            'employee_id': (employee or self.emp).id, 'at': (timezone.now() - ago).isoformat(), **extra,
        }

    def sync(self, *punches, sent_at=None):
        return self.kiosk.post('/api/kiosk/sync/', {
            'sent_at': (sent_at or timezone.now()).isoformat(), 'punches': list(punches),
        }, format='json')


class OfflineSyncTests(ClockTestCase):
    def test_roster_lets_the_tablet_check_pins_and_hides_other_companies(self):
        self.ctx['owner_b'].set_pin('4321')
        self.ctx['owner_b'].save()
        data = self.kiosk.get('/api/kiosk/roster/').data
        self.assertEqual([e['employee_id'] for e in data['employees']], [self.emp.id])
        self.assertEqual(data['employees'][0]['verifier'], offline_pin_verifier(self.emp.company_id, '4321'))
        self.assertNotIn('pin_hash', data['employees'][0])

    def test_roster_needs_an_active_device(self):
        KioskDevice.objects.filter(pk=self.device.pk).update(is_active=False)
        self.assertEqual(self.kiosk.get('/api/kiosk/roster/').status_code, 403)

    def test_queued_punches_keep_their_original_times(self):
        response = self.sync(self.punch('IN', timedelta(hours=9)),
                             self.punch('OUT', timedelta(hours=1), break_minutes=30))
        self.assertEqual([r['status'] for r in response.data['results']], ['OK', 'OK'])
        entry = TimeEntry.objects.get(employee=self.emp)
        self.assertAlmostEqual((entry.clock_out - entry.clock_in).total_seconds(), 8 * 3600, delta=5)
        self.assertEqual(entry.break_minutes, 30)

    def test_sending_twice_books_once(self):
        punch = self.punch('IN', timedelta(minutes=10))
        self.sync(punch)
        response = self.sync(punch)
        self.assertEqual(response.data['results'][0]['status'], 'OK')
        self.assertEqual(TimeEntry.objects.filter(employee=self.emp).count(), 1)

    def test_wrong_tablet_clock_is_corrected(self):
        wrong = timezone.now() - timedelta(hours=3)
        punch = {**self.punch('IN'), 'at': (wrong - timedelta(minutes=30)).isoformat()}
        self.sync(punch, sent_at=wrong)
        age = timezone.now() - TimeEntry.objects.get(employee=self.emp).clock_in
        self.assertAlmostEqual(age.total_seconds(), 30 * 60, delta=5)

    def test_punch_that_cannot_apply_is_kept_for_a_manager(self):
        response = self.sync(self.punch('OUT'))
        self.assertEqual(response.data['results'][0]['status'], 'CONFLICT')
        owner = api_client(self.ctx['owner'])
        punch_id = owner.get('/api/kiosk-punches/?status=CONFLICT&resolved=false').data['results'][0]['id']
        self.assertEqual(api_client(self.ctx['emp1']).get('/api/kiosk-punches/').status_code, 403)
        self.assertEqual(owner.post(f'/api/kiosk-punches/{punch_id}/resolve/').status_code, 200)
        self.assertTrue(KioskPunch.objects.get(pk=punch_id).resolved)

    def test_other_companys_employee_is_not_booked(self):
        response = self.sync(self.punch('IN', employee=self.ctx['owner_b']))
        self.assertEqual(response.data['results'][0]['status'], 'CONFLICT')
        self.assertFalse(TimeEntry.objects.filter(employee=self.ctx['owner_b']).exists())

    def test_forgotten_clock_out_is_flagged(self):
        self.sync(self.punch('IN', timedelta(hours=30)), self.punch('OUT'))
        self.assertEqual(TimeEntry.objects.get(employee=self.emp).status, 'FLAGGED')


class TapTests(ClockTestCase):
    def setUp(self):
        super().setUp()
        self.phone = api_client(self.emp)
        self.tag = api_client(self.ctx['owner']).get(f"/api/locations/{self.ctx['a1'].id}/tap-tag/").data['tag']
        self.kiosk.get('/api/kiosk/roster/')  # the tablet reports the shop's address

    def test_tap_clocks_in_and_out_on_the_shop_network(self):
        response = self.phone.post('/api/tap/', {'tag': self.tag, 'action': 'IN'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertIsNotNone(response.data['clocked_in_at'])
        TimeEntry.objects.filter(employee=self.emp).update(clock_in=timezone.now() - timedelta(hours=2))
        response = self.phone.post('/api/tap/', {'tag': self.tag, 'action': 'OUT', 'break_minutes': 15}, format='json')
        self.assertIsNone(response.data['clocked_in_at'])

    def test_copied_tag_is_useless_elsewhere(self):
        response = self.phone.post('/api/tap/', {'tag': self.tag, 'action': 'IN'}, format='json',
                                   REMOTE_ADDR='203.0.113.9')
        self.assertEqual(response.status_code, 403)
        self.assertFalse(TimeEntry.objects.filter(employee=self.emp).exists())

    def test_silent_tablet_no_longer_vouches(self):
        KioskDevice.objects.filter(pk=self.device.pk).update(last_seen_at=timezone.now() - timedelta(days=2))
        self.assertFalse(self.phone.get(f'/api/tap/?tag={self.tag}').data['on_site'])

    def test_tag_of_another_company_is_unknown(self):
        response = api_client(self.ctx['owner_b']).get(f'/api/tap/?tag={self.tag}')
        self.assertEqual(response.status_code, 404)

    def test_only_managers_read_the_tag_address(self):
        url = f"/api/locations/{self.ctx['a1'].id}/tap-tag/"
        self.assertEqual(self.phone.get(url).status_code, 403)
        other = f"/api/locations/{self.ctx['a2'].id}/tap-tag/"
        self.assertEqual(api_client(self.ctx['sup']).get(other).status_code, 404)


class MyOverviewTests(ClockTestCase):
    def test_shows_only_own_figures(self):
        now = timezone.now()
        for who in (self.emp, self.ctx['emp2']):
            TimeEntry.objects.create(employee=who, clock_in=now - timedelta(minutes=90),
                                     clock_out=now - timedelta(minutes=30))
        data = api_client(self.emp).get('/api/me/overview/').data
        self.assertEqual(len(data['entries']), 1)
        self.assertGreaterEqual(data['stats']['month_hours'] + data['stats']['last_month_hours'], 0.0)
        self.assertNotIn('hourly_wage', data)


class SafetyTests(ClockTestCase):
    def test_tablet_only_knows_the_people_of_its_own_location(self):
        other = self.ctx['emp2']  # works at the other location of the same company
        other.set_pin('5555')
        other.save()
        ids = [e['employee_id'] for e in self.kiosk.get('/api/kiosk/roster/').data['employees']]
        self.assertEqual(ids, [self.emp.id])
        result = self.sync(self.punch('IN', employee=other)).json()['results'][0]
        self.assertEqual(result['status'], 'CONFLICT')
        self.assertFalse(TimeEntry.objects.filter(employee=other).exists())
        response = self.kiosk.post('/api/kiosk/identify/', {'pin': '5555'}, format='json')
        self.assertEqual(response.status_code, 401)

    def test_deactivating_someone_flags_the_clock_in_they_leave_open(self):
        entry = TimeEntry.objects.create(employee=self.emp, clock_in=timezone.now() - timedelta(hours=3))
        response = api_client(self.ctx['owner'].user).post(f'/api/employees/{self.emp.id}/deactivate/')
        self.assertEqual(response.status_code, 200)
        entry.refresh_from_db()
        self.assertEqual(entry.status, 'FLAGGED')

    def test_deactivating_someone_clears_their_future_shifts_and_refuses_new_ones(self):
        now, owner = timezone.now(), api_client(self.ctx['owner'].user)
        past = self.shift(self.emp, self.ctx['a1'], now - timedelta(days=2))
        self.shift(self.emp, self.ctx['a1'], now + timedelta(days=2))
        owner.post(f'/api/employees/{self.emp.id}/deactivate/')
        self.assertEqual(list(Shift.objects.filter(employee=self.emp)), [past])
        response = owner.post('/api/shifts/', {
            'employee': self.emp.id, 'location': self.ctx['a1'].id, 'break_minutes': 0,
            'start_time': (now + timedelta(days=3)).isoformat(), 'end_time': (now + timedelta(days=3, hours=4)).isoformat(),
        }, format='json')
        self.assertEqual(response.status_code, 400)

    def shift(self, employee, location, start, status='PUBLISHED'):
        return Shift.objects.create(employee=employee, location=location, status=status,
                                    start_time=start, end_time=start + timedelta(hours=4))

    def test_helper_uses_the_tablet_where_the_shift_is(self):
        helper = self.ctx['emp2']  # at home in the other location
        helper.set_pin('555500')
        helper.save()
        self.shift(helper, self.ctx['a1'], timezone.now() + timedelta(hours=1), status='DRAFT')
        self.assertEqual(self.kiosk.post('/api/kiosk/identify/', {'pin': '555500'}, format='json').status_code, 401)
        Shift.objects.filter(employee=helper).update(status='PUBLISHED')
        self.assertEqual(self.kiosk.post('/api/kiosk/identify/', {'pin': '555500'}, format='json').status_code, 200)
        self.assertIn(helper.id, [e['employee_id'] for e in self.kiosk.get('/api/kiosk/roster/').data['employees']])
        self.assertEqual(self.sync(self.punch('IN', timedelta(minutes=5), helper)).data['results'][0]['status'], 'OK')
        Shift.objects.filter(employee=helper).delete()  # the plan changes, but they must get out again
        self.assertEqual(self.sync(self.punch('OUT', employee=helper)).data['results'][0]['status'], 'OK')

    def test_someone_of_another_company_never_gets_in_through_a_shift(self):
        stranger = self.ctx['owner_b']
        self.shift(stranger, self.ctx['a1'], timezone.now())
        self.assertEqual(self.sync(self.punch('IN', employee=stranger)).data['results'][0]['status'], 'CONFLICT')


class DeviceTokenTests(ClockTestCase):
    def test_only_the_hash_is_stored(self):
        self.device.refresh_from_db()
        self.assertNotEqual(self.device.token_hash, self.device.raw_token)
        stolen = APIClient(HTTP_X_DEVICE_TOKEN=self.device.token_hash)
        self.assertEqual(stolen.get('/api/kiosk/roster/').status_code, 403)

    def test_tablets_paired_before_the_change_stay_paired(self):
        KioskDevice.objects.filter(pk=self.device.pk).update(token_hash='a' * 64)  # as stored in the past
        import_module('apps.companies.migrations.0014_hash_device_tokens').hash_tokens(apps, None)
        old = APIClient(HTTP_X_DEVICE_TOKEN='a' * 64)
        self.assertEqual(old.get('/api/kiosk/roster/').status_code, 200)


class PageSizeTests(ClockTestCase):
    def test_a_page_may_be_larger_but_not_unlimited(self):
        owner = api_client(self.ctx['owner'])
        self.assertEqual(len(owner.get('/api/employees/?page_size=2').data['results']), 2)
        self.assertEqual(len(owner.get('/api/employees/?page_size=99999').data['results']), 4)
        self.assertEqual(Pages.max_page_size, 200)
