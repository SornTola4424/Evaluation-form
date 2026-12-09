from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from apps.accounts.models import User
from apps.forms.models import EvaluationForm
from apps.cycles.models import EvaluationCycle

class ReportsAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.filter(is_superuser=True).first()
        if not self.admin:
            self.admin = User.objects.create_superuser(
                username='admin_reports_tester',
                email='admin_reports_tester@example.com',
                password='Password123!'
            )

    def test_reports_summary(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/reports/summary/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('overall_stats', res.data)
        self.assertIn('forms', res.data)
        self.assertIn('cycles', res.data)

    def test_reports_forms_list(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/reports/forms/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIsInstance(res.data, list)

    def test_reports_form_detail(self):
        self.client.force_authenticate(user=self.admin)
        form = EvaluationForm.objects.first()
        if form:
            res = self.client.get(f'/api/v1/reports/forms/{form.id}/')
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertIn('form', res.data)
            self.assertIn('summary', res.data)
            self.assertIn('sections', res.data)
            self.assertIn('submissions', res.data)

    def test_user_data_report(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/reports/user-data/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('user', res.data)
        self.assertIn('metrics', res.data)
        self.assertIn('evaluation_results', res.data)
        self.assertIn('competency_radar', res.data)
        self.assertIn('created_forms', res.data)
        self.assertEqual(res.data['user']['username'], self.admin.username)
