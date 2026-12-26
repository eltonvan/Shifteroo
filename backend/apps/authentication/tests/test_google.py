"""Google sign-in. Google itself is replaced; the id token has the real format."""
import base64
import json
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.core import signing
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.authentication.models import AuthToken, GoogleIdentity, TermsAcceptance
from apps.companies.tests.factory import create_user

CLAIMS = {'iss': 'https://accounts.google.com', 'aud': 'client', 'sub': '1001', 'email': 'new@gmail.com',
          'email_verified': True, 'given_name': 'Nina', 'family_name': 'Neu'}


def id_token(claims):
    part = lambda value: base64.urlsafe_b64encode(json.dumps(value).encode()).rstrip(b'=').decode()
    return '.'.join([part({'alg': 'RS256', 'typ': 'JWT', 'kid': 'k'}), part(claims), 'c2ln'])


@override_settings(GOOGLE_CLIENT_ID='client', GOOGLE_CLIENT_SECRET='secret', PUBLIC_URL='https://example.test')
class GoogleTests(TestCase):
    def google(self, sign_up=False, accept_terms=False, status_code=200, **claims):
        with patch('apps.authentication.google.requests.post') as post:
            post.return_value.status_code = status_code
            post.return_value.json.return_value = (
                {'id_token': id_token({**CLAIMS, **claims})} if status_code == 200 else {'error': 'invalid_grant'})
            response = APIClient().post('/api/auth/google/', {
                'code': 'c', 'code_verifier': 'v' * 43, 'sign_up': sign_up, 'accept_terms': accept_terms}, format='json')
            self.sent = post.call_args
        return response

    def link(self, token, password='testpass123'):
        return APIClient().post('/api/auth/google/link/', {'link_token': token, 'password': password}, format='json')

    def test_off_without_secret(self):
        with override_settings(GOOGLE_CLIENT_SECRET=''):
            self.assertEqual(self.google().status_code, 404)
            self.assertIsNone(self.sent)
            self.assertEqual(APIClient().get('/api/auth/config/').data['google_client_id'], '')
        config = APIClient().get('/api/auth/config/').data
        self.assertEqual((config['google_client_id'], config['google_redirect_uri']),
                         ('client', 'https://example.test/google-callback'))
        self.assertNotIn('secret', json.dumps(config))

    def test_sign_up_then_sign_in(self):
        response = self.google(sign_up=True)
        self.assertEqual(response.status_code, 200)
        user = User.objects.get(email='new@gmail.com')
        self.assertEqual((user.username, user.first_name, user.has_usable_password()), ('new', 'Nina', False))
        self.assertTrue(AuthToken.objects.filter(user=user).exists())
        self.assertEqual(self.sent.kwargs['data']['code_verifier'], 'v' * 43)
        # The Google account counts, not its address.
        self.assertEqual(self.google(email='renamed@gmail.com').data['user']['id'], user.pk)
        self.assertEqual(User.objects.count(), 1)

    def test_sign_in_never_creates_an_account(self):
        response = self.google()
        self.assertEqual((response.status_code, response.data['code']), (404, 'no_account'))
        self.assertFalse(User.objects.exists())

    def test_a_recycled_address_does_not_open_the_old_account(self):
        self.google(sign_up=True)
        self.assertEqual(self.google(sub='2002').status_code, 409)

    @override_settings(TERMS_VERSION='2027-01')
    def test_sign_up_needs_the_terms(self):
        self.assertEqual(self.google(sign_up=True).data['code'], 'terms')
        self.assertFalse(User.objects.exists())
        self.assertEqual(self.google(sign_up=True, accept_terms=True).status_code, 200)
        self.assertEqual(TermsAcceptance.objects.get().version, '2027-01')

    def test_bad_tokens_are_refused(self):
        for claims in ({'email_verified': False}, {'email_verified': 'false'}, {'aud': 'other'},
                       {'iss': 'https://evil.test'}, {'sub': ''}, {'email': ''}):
            with self.subTest(claims):
                self.assertEqual(self.google(sign_up=True, **claims).status_code, 400)
        self.assertEqual(self.google(status_code=400).status_code, 400)
        with patch('apps.authentication.google.requests.post', side_effect=requests.ConnectionError):
            response = APIClient().post('/api/auth/google/', {'code': 'c', 'code_verifier': 'v' * 43}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.exists())

    def test_password_account_is_connected_with_its_password(self):
        user = create_user(username='boss', email='New@gmail.com')
        response = self.google(sign_up=True)
        self.assertEqual((response.status_code, response.data['code']), (409, 'link'))
        token = response.data['link_token']
        self.assertEqual(self.link(token, 'wrong').data['code'], 'wrong_password')
        self.assertFalse(GoogleIdentity.objects.exists())
        self.assertEqual(self.link(token).status_code, 200)
        self.assertEqual(self.google().data['user']['id'], user.pk)
        # Another Google account cannot be connected on top.
        self.assertNotIn('link_token', self.google(sub='2002').data)

    def test_link_token_is_checked(self):
        user = create_user(username='boss', email='new@gmail.com')
        forged = signing.dumps({'user': user.pk, 'sub': '1'}, salt='something-else')
        self.assertEqual(self.link(forged).status_code, 400)
        token = self.google().data['link_token']
        with patch('apps.authentication.views.LINK_SECONDS', -1):
            self.assertEqual(self.link(token).status_code, 400)
        self.assertFalse(GoogleIdentity.objects.exists())

    def test_guessing_the_password_here_is_locked_too(self):
        create_user(username='boss', email='new@gmail.com')
        token = self.google().data['link_token']
        for _ in range(8):
            self.link(token, 'wrong')
        self.assertEqual(self.link(token).status_code, 429)

    def test_deactivated_and_superusers_stay_out(self):
        self.google(sign_up=True)
        User.objects.update(is_active=False)
        self.assertEqual(self.google().status_code, 403)
        User.objects.all().delete()
        create_user(username='root', email='new@gmail.com', is_superuser=True)
        self.assertNotIn('link_token', self.google().data)
