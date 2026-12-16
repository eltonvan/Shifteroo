import re
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.authentication.models import AuthToken

OLD, NEW = 'OldPass123!', 'Brand-new-pass-77'


@override_settings(SEND_EMAIL_IN_BACKGROUND=False, PUBLIC_URL='https://shifteroo.de')
class PasswordResetTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user('sam', 'sam@example.com', OLD, first_name='Sam')

    def ask(self, email='sam@example.com', **extra):
        return self.client.post('/api/auth/password-reset/', {'email': email, **extra}, format='json')

    def link_params(self):
        body = mail.outbox[-1].body
        return re.search(r'/reset-password\?uid=([^&\s]+)&token=([^\s]+)', body).groups()

    def confirm(self, uid, token, password=NEW, confirm=None):
        return self.client.post('/api/auth/password-reset/confirm/', {
            'uid': uid, 'token': token, 'new_password': password, 'new_password_confirm': confirm or password,
        }, format='json')

    def test_known_and_unknown_addresses_get_the_same_answer(self):
        known, unknown = self.ask(), self.ask('nobody@example.com')
        self.assertEqual((known.status_code, known.data), (unknown.status_code, unknown.data))
        self.assertEqual(len(mail.outbox), 1)

    def test_mail_names_the_account_and_links_to_the_site(self):
        self.ask()
        message = mail.outbox[0]
        self.assertEqual(message.to, ['sam@example.com'])
        self.assertIn('„sam“', message.body)
        self.assertIn('https://shifteroo.de/reset-password?uid=', message.body)

    def test_inactive_accounts_get_no_mail(self):
        self.user.is_active = False
        self.user.save()
        self.ask()
        self.assertEqual(mail.outbox, [])

    def test_address_is_matched_ignoring_case(self):
        self.ask('SAM@Example.com')
        self.assertEqual(len(mail.outbox), 1)

    def test_a_link_sets_a_new_password_once(self):
        self.ask()
        uid, token = self.link_params()
        self.assertEqual(self.confirm(uid, token).status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW))
        # The same link again no longer works.
        self.assertEqual(self.confirm(uid, token, 'Another-pass-88').status_code, 400)

    def test_garbage_and_foreign_links_are_refused(self):
        self.ask()
        uid, token = self.link_params()
        for bad_uid, bad_token in [('zzz', token), (uid, 'wrong-token'), ('', ''), ('MTIzNDU', token)]:
            self.assertEqual(self.confirm(bad_uid, bad_token).status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(OLD))

    def test_expired_link_is_refused(self):
        self.ask()
        uid, token = self.link_params()
        with override_settings(PASSWORD_RESET_TIMEOUT=-1):
            self.assertEqual(self.confirm(uid, token).status_code, 400)

    def test_weak_or_mismatched_passwords_are_refused_and_the_link_survives(self):
        self.ask()
        uid, token = self.link_params()
        self.assertEqual(self.confirm(uid, token, '12345678').status_code, 400)
        self.assertEqual(self.confirm(uid, token, NEW, 'something-else').status_code, 400)
        self.assertEqual(self.confirm(uid, token).status_code, 200)

    def test_resetting_signs_out_every_device_and_lifts_a_lockout(self):
        AuthToken.objects.create(user=self.user)
        AuthToken.objects.create(user=self.user)
        for _ in range(8):
            self.client.post('/api/auth/login/', {'username': 'sam', 'password': 'wrong-password-1'}, format='json')
        self.assertEqual(self.client.post('/api/auth/login/', {'username': 'sam', 'password': OLD}, format='json').status_code, 429)
        self.ask()
        self.confirm(*self.link_params())
        self.assertFalse(AuthToken.objects.filter(user=self.user).exists())
        self.assertEqual(self.client.post('/api/auth/login/', {'username': 'sam', 'password': NEW}, format='json').status_code, 200)

    def test_a_forced_password_change_is_cleared(self):
        from apps.companies.tests.factory import create_company, create_employee_profile, create_location
        company = create_company()
        profile = create_employee_profile(self.user, company, create_location(company))
        profile.must_change_password = True
        profile.save()
        self.ask()
        self.confirm(*self.link_params())
        profile.refresh_from_db()
        self.assertFalse(profile.must_change_password)

    def test_one_address_cannot_be_flooded(self):
        for _ in range(6):
            self.ask()
        self.assertEqual(len(mail.outbox), 3)

    def test_requests_are_rate_limited_per_visitor(self):
        codes = [self.ask(f'x{i}@example.com').status_code for i in range(12)]
        self.assertEqual(codes[:10], [200] * 10)
        self.assertEqual(codes[10], 429)

    @override_settings(TURNSTILE_SITE_KEY='site', TURNSTILE_SECRET_KEY='secret')
    def test_captcha_is_required_when_configured(self):
        self.assertEqual(self.ask().status_code, 400)
        self.assertEqual(mail.outbox, [])
        with patch('apps.authentication.captcha.requests.post') as post:
            post.return_value.json.return_value = {'success': True}
            self.assertEqual(self.ask(turnstile_token='ok').status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

    def test_a_broken_mail_server_does_not_change_the_answer(self):
        with patch('django.core.mail.EmailMessage.send', side_effect=OSError('smtp down')):
            self.assertEqual(self.ask().status_code, 200)

    def test_bad_email_format_is_rejected(self):
        self.assertEqual(self.ask('not-an-email').status_code, 400)
