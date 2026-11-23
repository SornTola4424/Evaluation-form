from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from apps.accounts.models import User
from apps.cycles.models import EvaluationType, AcademicPeriod, EvaluationCycle

class EvaluationCycleAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.filter(is_superuser=True).first()
        if not self.admin:
            self.admin = User.objects.create_superuser(
                username='admin_cycles_tester',
                email='admin_cycles_tester@example.com',
                password='Password123!'
            )

        self.regular_user = User.objects.filter(is_superuser=False, is_staff=False).first()
        if not self.regular_user:
            self.regular_user = User.objects.create_user(
                username='regular_cycles_user',
                email='regular_cycles_user@example.com',
                password='Password123!'
            )

        self.eval_type = EvaluationType.objects.first()
        self.period = AcademicPeriod.objects.first()

    def test_list_cycles(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/cycles/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIsInstance(res.data, list)

    def test_list_evaluation_types_flat(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/evaluation-types/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        # Should be a flat array, not a paginated object
        self.assertIsInstance(res.data, list)
        self.assertGreater(len(res.data), 0)

    def test_list_academic_periods_flat(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get('/api/v1/academic-periods/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIsInstance(res.data, list)

    def test_create_evaluation_cycle_full(self):
        self.client.force_authenticate(user=self.admin)
        payload = {
            'code': 'TEST-CYCLE-FULL-01',
            'name': 'Staff Annual Review 2026-2027',
            'description': 'Full cycle creation test',
            'evaluation_type_id': self.eval_type.id if self.eval_type else 1,
            'period_id': self.period.id if self.period else None,
            'start_date': '2026-09-01',
            'end_date': '2027-06-30',
            'self_review_deadline': '2026-11-15',
            'evaluator_deadline': '2026-12-01',
            'calibration_deadline': '2026-12-15',
            'result_release_date': '2027-01-05',
            'status': 'DRAFT',
            'is_anonymous': False
        }
        res = self.client.post('/api/v1/cycles/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        cycle_id = res.data['id']
        self.assertEqual(res.data['code'], 'TEST-CYCLE-FULL-01')

        # Retrieve detail
        detail_res = self.client.get(f'/api/v1/cycles/{cycle_id}/')
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_res.data['name'], 'Staff Annual Review 2026-2027')

        # Clean up
        EvaluationCycle.objects.filter(pk=cycle_id).delete()

    def test_create_evaluation_cycle_minimal_with_empty_strings(self):
        self.client.force_authenticate(user=self.admin)
        payload = {
            'code': 'TEST-CYCLE-MIN-02',
            'name': 'Minimal Cycle Test',
            'description': '',
            'evaluation_type_id': self.eval_type.id if self.eval_type else 1,
            'period_id': '',
            'start_date': '2026-09-01',
            'end_date': '2027-06-30',
            'self_review_deadline': '',
            'evaluator_deadline': '',
            'calibration_deadline': '',
            'result_release_date': '',
            'status': 'DRAFT',
            'is_anonymous': False
        }
        res = self.client.post('/api/v1/cycles/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        cycle_id = res.data['id']

        # Clean up
        EvaluationCycle.objects.filter(pk=cycle_id).delete()

    def test_update_and_delete_cycle(self):
        self.client.force_authenticate(user=self.admin)
        # Create
        res = self.client.post('/api/v1/cycles/', {
            'code': 'TEST-CYCLE-UPD-03',
            'name': 'Initial Cycle Name',
            'evaluation_type_id': self.eval_type.id if self.eval_type else 1,
            'start_date': '2026-09-01',
            'end_date': '2027-06-30',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        cycle_id = res.data['id']

        # Update
        upd_res = self.client.put(f'/api/v1/cycles/{cycle_id}/', {
            'name': 'Updated Cycle Name'
        }, format='json')
        self.assertEqual(upd_res.status_code, status.HTTP_200_OK)
        self.assertEqual(upd_res.data['name'], 'Updated Cycle Name')

        # Delete
        del_res = self.client.delete(f'/api/v1/cycles/{cycle_id}/')
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)

    def test_permission_denied_for_regular_user(self):
        self.client.force_authenticate(user=self.regular_user)
        res = self.client.post('/api/v1/cycles/', {
            'code': 'HACK-CYCLE',
            'name': 'Unauthorized Cycle'
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
