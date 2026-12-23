from django.test import TestCase
from django.contrib.auth.models import User
from rest_framework.test import APIClient
from apps.authentication.models import AuthToken as Token
from rest_framework import status


class RegistrationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.valid_payload = {
            'username': 'newuser',
            'email': 'new@example.com',
            'password': 'SecurePass123!',
            'password_confirm': 'SecurePass123!',
            'first_name': 'New',
            'last_name': 'User',
        }

    def test_successful_registration_returns_token_and_user(self):
        response = self.client.post('/api/auth/register/', self.valid_payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn('token', response.data)
        self.assertIn('user', response.data)
        self.assertEqual(response.data['user']['username'], 'newuser')

    def test_registration_creates_user_and_token_in_db(self):
        self.client.post('/api/auth/register/', self.valid_payload, format='json')
        self.assertTrue(User.objects.filter(username='newuser').exists())
        user = User.objects.get(username='newuser')
        self.assertTrue(Token.objects.filter(user=user).exists())

    def test_password_mismatch_returns_error(self):
        payload = {**self.valid_payload, 'password_confirm': 'Mismatch1!'}
        response = self.client.post('/api/auth/register/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_duplicate_username_returns_error(self):
        User.objects.create_user(username='newuser', password='test123')
        response = self.client.post('/api/auth/register/', self.valid_payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_missing_required_fields_return_errors(self):
        response = self.client.post('/api/auth/register/', {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_weak_password_returns_error(self):
        payload = {**self.valid_payload, 'password': '123', 'password_confirm': '123'}
        response = self.client.post('/api/auth/register/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class LoginTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.password = 'TestPass123!'
        self.user = User.objects.create_user(
            username='loginuser', email='login@example.com',
            password=self.password, first_name='Login', last_name='User',
        )

    def test_successful_login_returns_token_and_user(self):
        response = self.client.post('/api/auth/login/', {
            'username': 'loginuser', 'password': self.password,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('token', response.data)
        self.assertEqual(response.data['user']['username'], 'loginuser')

    def test_login_creates_token_on_first_login(self):
        self.assertFalse(Token.objects.filter(user=self.user).exists())
        response = self.client.post('/api/auth/login/', {
            'username': 'loginuser', 'password': self.password,
        }, format='json')
        self.assertTrue(Token.objects.filter(user=self.user).exists())

    def test_wrong_password_returns_400(self):
        response = self.client.post('/api/auth/login/', {
            'username': 'loginuser', 'password': 'WrongPass1!',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_nonexistent_user_returns_400(self):
        response = self.client.post('/api/auth/login/', {
            'username': 'noone', 'password': 'Anything1!',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_empty_fields_return_400(self):
        response = self.client.post('/api/auth/login/', {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class LogoutTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='logoutuser', password='TestPass123!'
        )
        self.token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.token.raw_key}')

    def test_logout_deletes_token(self):
        response = self.client.post('/api/auth/logout/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(Token.objects.filter(user=self.user).exists())

    def test_unauthenticated_logout_returns_401(self):
        self.client.credentials()
        response = self.client.post('/api/auth/logout/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class GetUserTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='getuser', email='get@example.com',
            password='TestPass123!', first_name='Get', last_name='User',
        )
        self.token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.token.raw_key}')

    def test_authenticated_user_gets_own_info(self):
        response = self.client.get('/api/auth/user/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['username'], 'getuser')
        self.assertEqual(response.data['email'], 'get@example.com')

    def test_unauthenticated_gets_401(self):
        self.client.credentials()
        response = self.client.get('/api/auth/user/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class ChangePasswordTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.password = 'OldPass123!'
        self.user = User.objects.create_user(
            username='changepw', password=self.password,
        )
        self.token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.token.raw_key}')

    def test_successful_password_change(self):
        response = self.client.post('/api/auth/change-password/', {
            'old_password': self.password,
            'new_password': 'NewSecurePass456!',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('NewSecurePass456!'))

    def test_wrong_old_password_returns_error(self):
        response = self.client.post('/api/auth/change-password/', {
            'old_password': 'WrongOld1!',
            'new_password': 'NewSecurePass456!',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_weak_new_password_returns_error(self):
        response = self.client.post('/api/auth/change-password/', {
            'old_password': self.password,
            'new_password': '123',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_unauthenticated_gets_401(self):
        self.client.credentials()
        response = self.client.post('/api/auth/change-password/', {
            'old_password': 'x', 'new_password': 'y',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class AuthTokenRequiredTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_protected_company_endpoint_returns_401_without_token(self):
        endpoints = [
            ('GET', '/api/companies/'),
            ('POST', '/api/companies/'),
            ('GET', '/api/employees/'),
            ('GET', '/api/locations/'),
            ('GET', '/api/shifts/'),
            ('GET', '/api/timeentries/'),
            ('GET', '/api/auditlogs/'),
        ]
        for method, url in endpoints:
            fn = getattr(self.client, method.lower())
            response = fn(url)
            self.assertEqual(
                response.status_code, status.HTTP_401_UNAUTHORIZED,
                f'{method} {url} returned {response.status_code} instead of 401'
            )

    def test_invalid_token_returns_401(self):
        self.client.credentials(HTTP_AUTHORIZATION='Token invalidtoken123')
        response = self.client.get('/api/companies/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
