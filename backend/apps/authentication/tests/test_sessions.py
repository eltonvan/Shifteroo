from datetime import timedelta

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authentication.models import AuthToken, hash_key

PASSWORD = 'TestPass123!'


class SessionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(username='sam', password=PASSWORD)

    def login(self, password=PASSWORD):
        return APIClient().post('/api/auth/login/', {'username': 'sam', 'password': password}, format='json')

    def as_token(self, key):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Token {key}')
        return client

    def test_every_sign_in_is_its_own_session(self):
        phone, laptop = self.login().data['token'], self.login().data['token']
        self.assertNotEqual(phone, laptop)
        self.as_token(phone).post('/api/auth/logout/')
        self.assertEqual(self.as_token(phone).get('/api/auth/user/').status_code, 401)
        self.assertEqual(self.as_token(laptop).get('/api/auth/user/').status_code, 200)

    def test_unused_session_expires(self):
        key = self.login().data['token']
        AuthToken.objects.filter(pk=hash_key(key)).update(last_used_at=timezone.now() - timedelta(days=61))
        self.assertEqual(self.as_token(key).get('/api/auth/user/').status_code, 401)
        self.assertFalse(AuthToken.objects.filter(pk=hash_key(key)).exists())

    def test_new_password_signs_out_the_other_devices(self):
        phone, laptop = self.login().data['token'], self.login().data['token']
        response = self.as_token(laptop).post('/api/auth/change-password/', {
            'old_password': PASSWORD, 'new_password': 'BrandNewPass789!',
        }, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.as_token(phone).get('/api/auth/user/').status_code, 401)
        self.assertEqual(self.as_token(laptop).get('/api/auth/user/').status_code, 200)

    def test_account_is_locked_after_repeated_wrong_passwords(self):
        for _ in range(8):
            self.assertEqual(self.login('wrong-password-1').status_code, 400)
        self.assertEqual(self.login().status_code, 429)  # even the right one

    def test_success_resets_the_failure_count(self):
        for _ in range(5):
            self.login('wrong-password-1')
        self.assertEqual(self.login().status_code, 200)
        for _ in range(7):
            self.login('wrong-password-1')
        self.assertEqual(self.login().status_code, 200)


class SignInSpellingTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user('elton', 'elton@example.com', PASSWORD)

    def login(self, who, password=PASSWORD):
        return APIClient().post('/api/auth/login/', {'username': who, 'password': password}, format='json')

    def test_username_email_and_capitalisation_all_work(self):
        for who in ('elton', 'Elton', ' ELTON ', 'elton@example.com', 'Elton@Example.com'):
            self.assertEqual(self.login(who).status_code, 200, who)

    def test_wrong_password_still_fails_whatever_the_spelling(self):
        for who in ('elton', 'elton@example.com'):
            self.assertEqual(self.login(who, 'wrong-password-1').status_code, 400)

    def test_an_email_shared_by_two_accounts_is_not_guessed(self):
        User.objects.create_user('other', 'elton@example.com', PASSWORD)
        self.assertEqual(self.login('elton@example.com').status_code, 400)
        self.assertEqual(self.login('elton').status_code, 200)

    def test_an_inactive_account_cannot_be_reached_by_email(self):
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.login('elton@example.com').status_code, 400)

    def test_changing_the_spelling_does_not_reset_the_lockout(self):
        spellings = ['elton', 'Elton', 'elton@example.com', 'ELTON@EXAMPLE.COM']
        for i in range(8):
            self.login(spellings[i % 4], 'wrong-password-1')
        for who in spellings:
            self.assertEqual(self.login(who).status_code, 429, who)

    def test_unknown_names_get_the_same_error_as_wrong_passwords(self):
        a, b = self.login('nobody'), self.login('elton', 'wrong-password-1')
        self.assertEqual((a.status_code, a.data), (b.status_code, b.data))
