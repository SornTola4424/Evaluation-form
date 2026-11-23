from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from apps.accounts.models import User
from apps.cycles.models import EvaluationType
from apps.forms.models import EvaluationForm, FormSection, FormQuestion, RatingScale

class EvaluationFormAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        # Create an admin user
        self.admin = User.objects.filter(is_superuser=True).first()
        if not self.admin:
            self.admin = User.objects.create_superuser(
                username='admin_test_forms',
                email='admin_test_forms@example.com',
                password='Password123!'
            )

        # Standard user
        self.regular_user = User.objects.filter(is_superuser=False, is_staff=False).first()
        if not self.regular_user:
            self.regular_user = User.objects.create_user(
                username='regular_test_user',
                email='regular_test_user@example.com',
                password='Password123!'
            )

        self.eval_type = EvaluationType.objects.first()
        self.scale = RatingScale.objects.first()

    def test_list_forms(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get('/api/v1/forms/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsInstance(response.data, list)

    def test_create_form_and_detail(self):
        self.client.force_authenticate(user=self.admin)
        payload = {
            'code': 'TEST-UNIT-FORM-01',
            'version': 1,
            'name': 'Unit Test Form Template',
            'description': 'Created during unit test suite',
            'evaluation_type_id': self.eval_type.id if self.eval_type else 1,
            'default_scale_id': self.scale.id if self.scale else None,
            'total_weight': '100.00',
            'status': 'DRAFT'
        }
        response = self.client.post('/api/v1/forms/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        form_id = response.data['id']
        self.assertEqual(response.data['code'], 'TEST-UNIT-FORM-01')

        # Retrieve detail
        detail_res = self.client.get(f'/api/v1/forms/{form_id}/')
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_res.data['name'], 'Unit Test Form Template')

        # Cleanup
        EvaluationForm.objects.filter(pk=form_id).delete()

    def test_create_nested_form_with_sections_and_questions(self):
        self.client.force_authenticate(user=self.admin)
        payload = {
            'code': 'TEST-NESTED-FORM-02',
            'version': 1,
            'name': 'Comprehensive Performance Review 2026',
            'description': 'Nested review form with multiple question types',
            'evaluation_type_id': self.eval_type.id if self.eval_type else 1,
            'total_weight': '100.00',
            'status': 'DRAFT',
            'sections': [
                {
                    'title': 'Core Competency Section',
                    'title_km': 'សមត្ថភាពស្នូល',
                    'description': 'Evaluating key job responsibilities',
                    'weight': '60.00',
                    'sort_order': 1,
                    'questions': [
                        {
                            'question_text': 'Consistently delivers high quality results on time',
                            'question_text_km': 'ផ្តល់លទ្ធផលការងារប្រកបដោយគុណភាពខ្ពស់',
                            'question_type': 'RATING',
                            'weight': '30.00',
                            'is_required': True,
                            'is_scored': True,
                            'sort_order': 1
                        },
                        {
                            'question_text': 'What were your most significant project milestones?',
                            'question_text_km': 'តើសមិទ្ធផលការងារសំខាន់បំផុតរបស់អ្នកជាអ្វី?',
                            'question_type': 'TEXT',
                            'weight': '30.00',
                            'is_required': True,
                            'is_scored': False,
                            'sort_order': 2
                        }
                    ]
                },
                {
                    'title': 'Leadership & Cultural Values',
                    'title_km': 'ភាពជាអ្នកដឹកនាំ និងវប្បធម៌ស្ថាប័ន',
                    'weight': '40.00',
                    'sort_order': 2,
                    'questions': [
                        {
                            'question_text': 'Actively collaborates and assists team members',
                            'question_type': 'RATING',
                            'weight': '40.00',
                            'is_required': True,
                            'is_scored': True,
                            'sort_order': 1
                        }
                    ]
                }
            ]
        }
        response = self.client.post('/api/v1/forms/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        form_id = response.data['id']
        self.assertEqual(len(response.data['sections']), 2)
        self.assertEqual(len(response.data['sections'][0]['questions']), 2)
        self.assertEqual(len(response.data['sections'][1]['questions']), 1)

        # Cleanup
        FormQuestion.objects.filter(section__form_id=form_id).delete()
        FormSection.objects.filter(form_id=form_id).delete()
        EvaluationForm.objects.filter(pk=form_id).delete()

    def test_add_section_and_question_incrementally(self):
        self.client.force_authenticate(user=self.admin)
        # 1. Create base form
        form_res = self.client.post('/api/v1/forms/', {
            'code': 'TEST-INCR-FORM-03',
            'version': 1,
            'name': 'Incremental Form Creation',
            'evaluation_type_id': self.eval_type.id if self.eval_type else 1,
            'total_weight': '100.00',
            'status': 'DRAFT'
        }, format='json')
        self.assertEqual(form_res.status_code, status.HTTP_201_CREATED)
        form_id = form_res.data['id']

        # 2. Add section
        sec_res = self.client.post(f'/api/v1/forms/{form_id}/sections/', {
            'title': 'Dynamic Section 1',
            'weight': '50.00',
            'sort_order': 1
        }, format='json')
        self.assertEqual(sec_res.status_code, status.HTTP_201_CREATED)
        section_id = sec_res.data['section_id']

        # 3. Add question to section
        q_res = self.client.post(f'/api/v1/sections/{section_id}/questions/', {
            'question_text': 'Does the employee communicate clearly?',
            'question_type': 'BOOLEAN',
            'weight': '25.00',
            'is_required': True,
            'is_scored': True,
            'sort_order': 1
        }, format='json')
        self.assertEqual(q_res.status_code, status.HTTP_201_CREATED)
        question_id = q_res.data['id']

        # 4. Verify question in form detail
        detail = self.client.get(f'/api/v1/forms/{form_id}/')
        self.assertEqual(len(detail.data['sections']), 1)
        self.assertEqual(len(detail.data['sections'][0]['questions']), 1)

        # 5. Delete question
        del_q = self.client.delete(f'/api/v1/questions/{question_id}/')
        self.assertEqual(del_q.status_code, status.HTTP_200_OK)

        # 6. Delete section
        del_s = self.client.delete(f'/api/v1/sections/{section_id}/')
        self.assertEqual(del_s.status_code, status.HTTP_200_OK)

        # 7. Delete form
        del_f = self.client.delete(f'/api/v1/forms/{form_id}/')
        self.assertEqual(del_f.status_code, status.HTTP_200_OK)

    def test_permission_denied_for_non_admin(self):
        self.client.force_authenticate(user=self.regular_user)
        response = self.client.post('/api/v1/forms/', {
            'code': 'UNAUTHORIZED-FORM',
            'name': 'Hacker Form'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
