from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.db import connection
from rest_framework.test import APIClient
from rest_framework import status
from apps.accounts.models import User
from apps.results.models import EvaluationResult, CalibrationSession

class ResultsAPITestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.filter(username="admin").first()
        self.client.force_authenticate(user=self.admin)

    def test_my_results_list(self):
        response = self.client.get('/api/v1/results/my/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsInstance(response.data, list)

    def test_result_detail(self):
        result = EvaluationResult.objects.first()
        if result:
            response = self.client.get(f'/api/v1/results/{result.id}/')
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertIn('radar_data', response.data)
            self.assertIn('rating_band', response.data)

    def test_calibration_board_results(self):
        response = self.client.get('/api/v1/calibration/results/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('results', response.data)
        self.assertIn('sessions', response.data)

    def test_calibration_board_num_queries_bounded(self):
        # Calibration board should have a constant bounded number of queries regardless of items (No N+1)
        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get('/api/v1/calibration/results/')
            self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertLessEqual(len(ctx.captured_queries), 12, f"Too many queries in calibration board: {len(ctx.captured_queries)}")
