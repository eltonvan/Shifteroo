from django.test import TestCase
from django.contrib.auth.models import User
from rest_framework.test import APIClient
from rest_framework.authtoken.models import Token
from rest_framework import status
import json

class AuthenticationTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user_data = {
            'username': 'testuser',
            'email': 'test@example.com',
            'password': 'testpass123',
            'password_confirm': 'testpass123',
            'first_name': 'Test',
            'last_name': 'User'
        }
        
    def test_user_registration(self):
        """Test user registration endpoint"""
        response = self.client.post('/api/auth/register/', self.user_data)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        
        # Verify user was created
        user = User.objects.get(username='testuser')
        self.assertEqual(user.email, 'test@example.com')
        self.assertEqual(user.first_name, 'Test')
        self.assertEqual(user.last_name, 'User')
        
        # Verify token was returned
        data = response.data
        self.assertIn('token', data)
        self.assertIn('user', data)
        self.assertEqual(data['user']['username'], 'testuser')
        
    def test_user_registration_password_mismatch(self):
        """Test user registration with password mismatch"""
        self.user_data['password_confirm'] = 'differentpassword'
        response = self.client.post('/api/auth/register/', self.user_data)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        
    def test_user_login(self):
        """Test user login endpoint"""
        # First register a user
        self.client.post('/api/auth/register/', self.user_data)
        
        # Now try to login
        login_data = {
            'username': 'testuser',
            'password': 'testpass123'
        }
        response = self.client.post('/api/auth/login/', login_data)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        data = response.data
        self.assertIn('token', data)
        self.assertIn('user', data)
        self.assertEqual(data['user']['username'], 'testuser')
        
    def test_user_login_invalid_credentials(self):
        """Test user login with invalid credentials"""
        login_data = {
            'username': 'nonexistent',
            'password': 'wrongpass'
        }
        response = self.client.post('/api/auth/login/', login_data)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        
    def test_get_user_authenticated(self):
        """Test get user endpoint with authentication"""
        # Register and login
        self.client.post('/api/auth/register/', self.user_data)
        login_data = {
            'username': 'testuser',
            'password': 'testpass123'
        }
        login_response = self.client.post('/api/auth/login/', login_data)
        
        token = login_response.data['token']
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + token)
        
        response = self.client.get('/api/auth/user/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['username'], 'testuser')
        
    def test_get_user_unauthenticated(self):
        """Test get user endpoint without authentication"""
        response = self.client.get('/api/auth/user/')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        
    def test_change_password(self):
        """Test password change functionality"""
        # Register and login
        self.client.post('/api/auth/register/', self.user_data)
        login_data = {
            'username': 'testuser',
            'password': 'testpass123'
        }
        login_response = self.client.post('/api/auth/login/', login_data)
        
        token = login_response.data['token']
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + token)
        
        # Change password
        change_data = {
            'old_password': 'testpass123',
            'new_password': 'newpass456'
        }
        response = self.client.post('/api/auth/change-password/', change_data)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
    def test_change_password_wrong_old_password(self):
        """Test password change with wrong old password"""
        # Register and login
        self.client.post('/api/auth/register/', self.user_data)
        login_data = {
            'username': 'testuser',
            'password': 'testpass123'
        }
        login_response = self.client.post('/api/auth/login/', login_data)
        
        token = login_response.data['token']
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + token)
        
        # Try to change password with wrong old password
        change_data = {
            'old_password': 'wrongpassword',
            'new_password': 'newpass456'
        }
        response = self.client.post('/api/auth/change-password/', change_data)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        
    def test_logout(self):
        """Test logout functionality"""
        # Register and login
        self.client.post('/api/auth/register/', self.user_data)
        login_data = {
            'username': 'testuser',
            'password': 'testpass123'
        }
        login_response = self.client.post('/api/auth/login/', login_data)
        
        token = login_response.data['token']
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + token)
        
        # Logout
        response = self.client.post('/api/auth/logout/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Try accessing protected endpoint after logout
        get_user_response = self.client.get('/api/auth/user/')
        self.assertEqual(get_user_response.status_code, status.HTTP_401_UNAUTHORIZED)