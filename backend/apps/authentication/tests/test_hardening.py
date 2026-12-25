from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, override_settings
from apps.companies.counters import counters
from rest_framework.test import APIClient

from apps.authentication.models import AuthToken, TermsAcceptance, hash_key
from apps.authentication.serializers import LOGIN_FAILURE_LIMIT

PASSWORD = 'TestPass123!'


class TokenStorageTests(TestCase):
    def test_database_holds_only_a_hash_of_the_token(self):
        user = User.objects.create_user(username='ann', password=PASSWORD)
        secret = APIClient().post('/api/auth/login/', {'username': 'ann', 'password': PASSWORD}, format='json').data['token']
        stored = AuthToken.objects.get(user=user)
        self.assertNotEqual(stored.key, secret)
        self.assertEqual(stored.key, hash_key(secret))

    def test_the_stored_hash_is_not_a_working_token(self):
        user = User.objects.create_user(username='ann', password=PASSWORD)
        stored = AuthToken.objects.create(user=user)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Token {stored.key}')
        self.assertEqual(client.get('/api/auth/user/').status_code, 401)
        client.credentials(HTTP_AUTHORIZATION=f'Token {stored.raw_key}')
        self.assertEqual(client.get('/api/auth/user/').status_code, 200)


class RegistrationTests(TestCase):
    payload = {'username': 'newbie', 'email': 'new@example.de', 'password': PASSWORD,
               'password_confirm': PASSWORD, 'first_name': 'N', 'last_name': 'B'}

    def setUp(self):
        cache.clear()

    def test_email_already_in_use_is_rejected_whatever_the_capitalisation(self):
        User.objects.create_user(username='other', email='New@Example.de', password=PASSWORD)
        response = APIClient().post('/api/auth/register/', self.payload, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('email', response.data)

    def test_username_differing_only_in_capitals_is_rejected(self):
        User.objects.create_user(username='NewBie', email='x@example.de', password=PASSWORD)
        response = APIClient().post('/api/auth/register/', self.payload, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('username', response.data)

    def test_email_is_required(self):
        response = APIClient().post('/api/auth/register/', {**self.payload, 'email': ''}, format='json')
        self.assertEqual(response.status_code, 400)


class LockoutTests(TestCase):
    def setUp(self):
        cache.clear()
        User.objects.create_user(username='sam', password=PASSWORD)

    def attempt(self, address, password='wrong'):
        return APIClient().post('/api/auth/login/', {'username': 'sam', 'password': password},
                                format='json', REMOTE_ADDR=address)

    def test_a_stranger_cannot_lock_the_owner_out_of_their_own_network(self):
        for _ in range(LOGIN_FAILURE_LIMIT + 2):
            self.attempt('203.0.113.9')
        self.assertEqual(self.attempt('203.0.113.9', PASSWORD).status_code, 429)
        self.assertEqual(self.attempt('198.51.100.7', PASSWORD).status_code, 200)

    def test_new_password_lifts_the_lock(self):
        from apps.authentication.serializers import clear_login_failures
        for _ in range(LOGIN_FAILURE_LIMIT):
            self.attempt('203.0.113.9')
        self.assertEqual(self.attempt('203.0.113.9', PASSWORD).status_code, 429)
        clear_login_failures('sam')
        self.assertEqual(self.attempt('203.0.113.9', PASSWORD).status_code, 200)


class TermsTests(TestCase):
    payload = RegistrationTests.payload

    def setUp(self):
        cache.clear()

    def register(self, **extra):
        return APIClient().post('/api/auth/register/', {**self.payload, **extra}, format='json')

    def test_not_asked_for_while_the_texts_are_drafts(self):
        self.assertEqual(self.register().status_code, 201)
        self.assertEqual(TermsAcceptance.objects.count(), 0)

    @override_settings(TERMS_VERSION='2027-01')
    def test_published_terms_must_be_accepted(self):
        response = self.register()
        self.assertEqual(response.status_code, 400)
        self.assertIn('accept_terms', response.data)
        self.assertEqual(self.register(accept_terms=False).status_code, 400)
        self.assertFalse(User.objects.exists())

    @override_settings(TERMS_VERSION='2027-01')
    def test_version_and_time_are_recorded(self):
        self.assertEqual(self.register(accept_terms=True).status_code, 201)
        accepted = TermsAcceptance.objects.get()
        self.assertEqual((accepted.user.username, accepted.version), ('newbie', '2027-01'))
        self.assertIsNotNone(accepted.accepted_at)
        self.assertEqual(APIClient().get('/api/auth/config/').data['terms_version'], '2027-01')


class CounterTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user('boss', 'boss@example.de', PASSWORD)

    def login(self, name, password=PASSWORD, address='203.0.113.5'):
        return APIClient().post(
            '/api/auth/login/', {'username': name, 'password': password}, format='json', REMOTE_ADDR=address)

    def test_a_lock_survives_many_other_counters(self):
        for _ in range(8):
            self.login('boss', 'wrong')
        for i in range(700):
            counters.set(f'pw_reset_mails:{i}', 1, 3600)
        self.assertEqual(self.login('boss').status_code, 429)

    def test_one_ipv6_connection_counts_as_one_visitor(self):
        answers = [self.login(f'nobody{i}', 'x', f'2001:db8:1:1::{i:x}').status_code for i in range(25)]
        self.assertEqual(answers.count(429), 5)
        self.assertEqual(self.login('nobody', 'x', '2001:db8:1:2::1').status_code, 400)

    def test_nobody_can_take_an_address_as_username(self):
        data = {'username': 'boss@example.de', 'email': 'other@example.de', 'password': PASSWORD,
                'password_confirm': PASSWORD, 'first_name': 'A', 'last_name': 'B'}
        response = APIClient().post('/api/auth/register/', data, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('username', response.json())

    def test_the_owner_of_an_address_signs_in_despite_an_older_look_alike_username(self):
        User.objects.create_user('boss@example.de', 'other@example.de', 'another-Pass-77')
        self.assertEqual(self.login('boss@example.de').json()['user']['username'], 'boss')
