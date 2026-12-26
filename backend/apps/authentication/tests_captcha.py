from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

DATA = {
    'username': 'new', 'email': 'new@example.com', 'first_name': 'N', 'last_name': 'P',
    'password': 'Sm0ke-test-pass', 'password_confirm': 'Sm0ke-test-pass',
}


class CaptchaTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def register(self, **extra):
        return self.client.post('/api/auth/register/', {**DATA, **extra}, format='json')

    @override_settings(TURNSTILE_SITE_KEY='', TURNSTILE_SECRET_KEY='')
    def test_off_without_keys(self):
        self.assertEqual(self.client.get('/api/auth/config/').data, {'turnstile_site_key': '', 'terms_version': '', 'billing_live': False,
                          'google_client_id': '', 'google_redirect_uri': ''})
        self.assertEqual(self.register().status_code, 201)

    @override_settings(TURNSTILE_SITE_KEY='site', TURNSTILE_SECRET_KEY='secret')
    def test_sign_up_needs_a_valid_token(self):
        self.assertEqual(self.client.get('/api/auth/config/').data, {'turnstile_site_key': 'site', 'terms_version': '', 'billing_live': False,
                          'google_client_id': '', 'google_redirect_uri': ''})
        self.assertEqual(self.register().status_code, 400)
        with patch('apps.authentication.captcha.requests.post') as post:
            post.return_value.json.return_value = {'success': False}
            self.assertEqual(self.register(turnstile_token='bad').status_code, 400)
            self.assertFalse(User.objects.exists())
            post.return_value.json.return_value = {'success': True}
            self.assertEqual(self.register(turnstile_token='good').status_code, 201)
