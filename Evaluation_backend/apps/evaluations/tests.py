from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.db import connection
from rest_framework.test import APIClient
from rest_framework import status
from apps.accounts.models import User
from apps.evaluations.models import Evaluation, EvaluationAssignment
from apps.evaluations.services.oracle_procs import OracleEvaluationProcs

class OraclePLSQLWrapperTestCase(TestCase):
    def test_get_grade(self):
        grade_a = OracleEvaluationProcs.get_grade(None, 4.75)
        grade_c = OracleEvaluationProcs.get_grade(None, 3.0)
        grade_e = OracleEvaluationProcs.get_grade(None, 1.2)
        self.assertEqual(grade_a, 'A')
        self.assertEqual(grade_c, 'C')
        self.assertEqual(grade_e, 'E')

    def test_rel_weight(self):
        weight = OracleEvaluationProcs.rel_weight(None, 'MANAGER')
        self.assertIsInstance(weight, float)


class EvaluationAPITestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.filter(username="admin").first()
        self.client.force_authenticate(user=self.admin)

    def test_my_evaluations_list(self):
        response = self.client.get('/api/v1/evaluations/my/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsInstance(response.data, list)

    def test_evaluation_detail_and_autosave(self):
        evaluation = Evaluation.objects.first()
        if evaluation:
            # Test detail
            detail_res = self.client.get(f'/api/v1/evaluations/{evaluation.id}/')
            self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
            self.assertIn('form', detail_res.data)
            self.assertIn('assignment', detail_res.data)

            # Test save answers
            payload = {
                "overall_comment": "Testing autosave functionality",
                "answers": []
            }
            save_res = self.client.put(f'/api/v1/evaluations/{evaluation.id}/answers/', payload, format='json')
            self.assertEqual(save_res.status_code, status.HTTP_200_OK)
            self.assertTrue(save_res.data['success'])

    def test_my_evaluations_queries_bounded(self):
        # List endpoint query count must be bounded and not scale with number of assignments (No N+1)
        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get('/api/v1/evaluations/my/')
            self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertLessEqual(len(ctx.captured_queries), 6, f"Too many queries in my-evaluations: {len(ctx.captured_queries)}")

    def test_evaluation_runner_queries_bounded(self):
        evaluation = Evaluation.objects.first()
        if evaluation:
            with CaptureQueriesContext(connection) as ctx:
                response = self.client.get(f'/api/v1/evaluations/{evaluation.id}/')
                self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertLessEqual(len(ctx.captured_queries), 12, f"Too many queries in evaluation runner: {len(ctx.captured_queries)}")
