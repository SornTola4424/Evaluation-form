from django.test import SimpleTestCase
from rest_framework.test import APIClient
from rest_framework import status
from apps.accounts.models import User, Role, UserRole

class AccountsAuthTestCase(SimpleTestCase):
    databases = {'default'}

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.filter(username='admin').first()

    def test_health_check_endpoint(self):
        response = self.client.get('/api/health/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['status'], 'HEALTHY')
        self.assertEqual(response.data['database']['status'], 'CONNECTED')
        self.assertTrue(response.data['pkg_evaluation_valid'])

    def test_jwt_login_success(self):
        response = self.client.post('/api/v1/auth/login/', {
            'username': 'admin',
            'password': 'admin123'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)
        self.assertEqual(response.data['user']['username'], 'admin')

    def test_jwt_login_failure(self):
        response = self.client.post('/api/v1/auth/login/', {
            'username': 'admin',
            'password': 'wrongpassword_xyz'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_authenticated_profile_view(self):
        login_res = self.client.post('/api/v1/auth/login/', {
            'username': 'admin',
            'password': 'admin123'
        }, format='json')
        token = login_res.data['access']

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        response = self.client.get('/api/v1/users/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['username'], 'admin')
        self.assertIn('SUPER_ADMIN', response.data['roles'])
