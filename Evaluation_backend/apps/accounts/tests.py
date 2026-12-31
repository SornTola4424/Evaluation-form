from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from apps.accounts.models import User, Role, UserRole

class AccountsAuthTestCase(TestCase):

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
        self.assertIn('HR', response.data['roles'])

    def test_oracle_error_translation_handler(self):
        from apps.common.exceptions import parse_oracle_error
        # ORA-20001 (Missing required answer) should translate to ValidationError (HTTP 400)
        ora_exc = Exception("ORA-20001: All required questions in section must be answered before submission\nORA-06512: at SORNTOLA.PKG_EVALUATION")
        parsed = parse_oracle_error(ora_exc)
        self.assertIsNotNone(parsed)
        self.assertEqual(parsed.status_code, 400)
        self.assertIn("All required questions in section must be answered", str(parsed))

        # ORA-20040 (Oversized image) should translate to PayloadTooLarge (HTTP 413)
        ora_large = Exception("ORA-20040: Avatar image exceeds 2MB limit\nORA-06512")
        parsed_large = parse_oracle_error(ora_large)
        self.assertIsNotNone(parsed_large)
        self.assertEqual(parsed_large.status_code, 413)

    def test_user_registration(self):
        import uuid
        unique_id = uuid.uuid4().hex[:8]
        reg_data = {
            'username': f'testreg_{unique_id}',
            'email': f'testreg_{unique_id}@example.com',
            'password': 'Password123!',
            'first_name': 'Test',
            'last_name': 'User',
            'phone': '+855 12 345 678',
            'user_type': 'STAFF'
        }
        res = self.client.post('/api/v1/auth/register/', reg_data, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data['success'])
        self.assertIn('access', res.data)
        self.assertIn('refresh', res.data)
        self.assertEqual(res.data['user']['username'], reg_data['username'])

        # Verify new user can authenticate and access profile
        token = res.data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        profile_res = self.client.get('/api/v1/users/me/')
        self.assertEqual(profile_res.status_code, status.HTTP_200_OK)
        self.assertEqual(profile_res.data['username'], reg_data['username'])

    def test_change_password_endpoint(self):
        self.client.force_authenticate(user=self.user)
        # 1. Incorrect old password fails
        res_fail = self.client.post('/api/v1/auth/change-password/', {
            'old_password': 'wrongpassword',
            'new_password': 'newpassword123'
        }, format='json')
        self.assertEqual(res_fail.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Too short new password fails
        res_short = self.client.post('/api/v1/auth/change-password/', {
            'old_password': 'admin123',
            'new_password': '123'
        }, format='json')
        self.assertEqual(res_short.status_code, status.HTTP_400_BAD_REQUEST)

    def test_user_avatar_upload_and_get(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.client.force_authenticate(user=self.user)

        # 1x1 valid PNG binary
        tiny_png = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\rIDATx\x9cc\xf8\xff\xff?\x00\x05\xfe\x02\xfe\r\xefB\xb8\x00\x00\x00\x00IEND\xaeB`\x82'
        uploaded = SimpleUploadedFile("avatar.png", tiny_png, content_type="image/png")

        upload_res = self.client.post(f'/api/v1/users/{self.user.id}/avatar/', {'avatar': uploaded}, format='multipart')
        self.assertEqual(upload_res.status_code, status.HTTP_200_OK)
        self.assertTrue(upload_res.data['success'])

        # Fetch avatar back
        get_res = self.client.get(f'/api/v1/users/{self.user.id}/avatar/')
        self.assertEqual(get_res.status_code, status.HTTP_200_OK)
        self.assertEqual(get_res.headers['Content-Type'], 'image/png')
        self.assertIn('ETag', get_res.headers)
        self.assertEqual(bytes(get_res.getvalue()), tiny_png)


class SignUpTests(TestCase):
    def test_sign_up_is_always_staff_and_shows_no_invented_department(self):
        client = APIClient()
        res = client.post('/api/v1/auth/register/', {
            'username': 'signup_test', 'email': 'signup_test@example.com', 'password': 'Password123!',
            'user_type': 'TEACHER', 'role_codes': ['HR'], 'is_staff': True,
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username='signup_test')
        self.assertEqual((user.user_type, user.get_role_codes(), user.is_staff), ('STAFF', ['STAFF'], False))
        self.assertIsNone(user.department)
        self.assertIsNone(user.position_title)
