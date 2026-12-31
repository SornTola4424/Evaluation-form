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
        # A fresh account without roles: an existing one could be HR or a manager
        self.regular_user = User.objects.create_user(
            username='regular_test_user',
            email='regular_test_user@example.com',
            password='Password123!'
        )

        self.eval_type = EvaluationType.objects.first()
        self.scale = RatingScale.objects.first()

        # A published form of the admin's, so the tests do not depend on what the database holds
        self.public_form = EvaluationForm.objects.create(
            code='TEST-PUBLIC-FORM', name='Public test form', evaluation_type=self.eval_type,
            status='PUBLISHED', created_by=self.admin)
        section = FormSection.objects.create(form=self.public_form, title='Section', weight=100)
        FormQuestion.objects.create(section=section, question_text='Rate us', question_type='RATING',
                                    scale=self.scale, is_required=True)
        FormQuestion.objects.create(section=section, question_text='Comments', question_type='TEXT',
                                    is_required=False, is_scored=False)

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

    def test_user_can_create_own_form_and_cannot_modify_others(self):
        # 1. Regular user creates their own form successfully
        self.client.force_authenticate(user=self.regular_user)
        response = self.client.post('/api/v1/forms/', {
            'code': 'USER-OWN-FORM-01',
            'name': 'User Created Survey Form'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user_form_id = response.data['id']

        # 2. Regular user CANNOT delete or modify an admin-created form
        res_del = self.client.delete(f'/api/v1/forms/{self.public_form.id}/')
        self.assertEqual(res_del.status_code, status.HTTP_403_FORBIDDEN)

        # 3. Clean up user's own form
        del_own = self.client.delete(f'/api/v1/forms/{user_form_id}/')
        self.assertEqual(del_own.status_code, status.HTTP_200_OK)

    def test_public_form_detail_and_submit_by_guest(self):
        # 1. Fetch form 1 as a guest without authentication
        self.client.logout()
        res = self.client.get(f'/api/v1/public/forms/{self.public_form.id}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['id'], self.public_form.id)
        self.assertFalse(res.data['respondent_info']['is_authenticated'])
        self.assertGreater(len(res.data['sections']), 0)

        # 2. Submit form as a guest
        questions = []
        for sec in res.data['sections']:
            for q in sec['questions']:
                questions.append(q)

        answers = []
        for q in questions:
            if q['question_type'] == 'RATING':
                answers.append({'question_id': q['id'], 'rating_value': 4.0})
            elif q['question_type'] == 'TEXT':
                answers.append({'question_id': q['id'], 'text_value': 'Great guest feedback'})
            else:
                answers.append({'question_id': q['id'], 'is_not_applicable': True})

        submit_payload = {
            'guest_name': 'Somnang Meas',
            'guest_email': 'somnang.meas@example.com',
            'overall_comment': 'Excellent service and evaluation system',
            'strengths': 'Very fast and responsive',
            'improvements': 'None observed',
            'answers': answers
        }

        submit_res = self.client.post(f'/api/v1/public/forms/{self.public_form.id}/submit/', submit_payload, format='json')
        self.assertEqual(submit_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(submit_res.data['success'])
        self.assertEqual(submit_res.data['status'], 'SUBMITTED')
        self.assertIsNotNone(submit_res.data['overall_score'])

    def test_public_form_detail_and_submit_by_authenticated_user(self):
        # Authenticate as regular user
        self.client.force_authenticate(user=self.regular_user)
        res = self.client.get(f'/api/v1/public/forms/{self.public_form.id}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['respondent_info']['is_authenticated'])
        self.assertEqual(res.data['respondent_info']['id'], self.regular_user.id)

        # Submit as authenticated user
        questions = []
        for sec in res.data['sections']:
            for q in sec['questions']:
                questions.append(q)

        answers = []
        for q in questions:
            if q['question_type'] == 'RATING':
                answers.append({'question_id': q['id'], 'rating_value': 5.0})
            elif q['question_type'] == 'TEXT':
                answers.append({'question_id': q['id'], 'text_value': 'Feedback from authenticated staff'})
            else:
                answers.append({'question_id': q['id'], 'is_not_applicable': True})

        submit_payload = {
            'overall_comment': 'Authenticated staff review',
            'strengths': 'High teamwork',
            'answers': answers
        }
        submit_res = self.client.post(f'/api/v1/public/forms/{self.public_form.id}/submit/', submit_payload, format='json')
        self.assertEqual(submit_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(submit_res.data['success'])
        self.assertEqual(submit_res.data['status'], 'SUBMITTED')

    def test_empty_form_cannot_be_published(self):
        self.client.force_authenticate(user=self.regular_user)
        payload = {'code': 'TEST-EMPTY-FORM', 'name': 'Empty form'}
        self.assertEqual(self.client.post('/api/v1/forms/', {**payload, 'status': 'PUBLISHED'},
                                          format='json').status_code, 400)
        form_id = self.client.post('/api/v1/forms/', payload, format='json').data['id']
        url = f'/api/v1/forms/{form_id}/'
        section = self.client.post(f'{url}sections/', {'title': 'S', 'weight': 100}, format='json').data['id']
        res = self.client.put(url, {'status': 'PUBLISHED'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('at least one question', res.data['error'])

        self.client.post(f'/api/v1/sections/{section}/questions/',
                         {'question_text': 'Q', 'question_type': 'TEXT'}, format='json')
        self.assertEqual(self.client.put(url, {'status': 'PUBLISHED'}, format='json').status_code, 200)

    def test_published_form_keeps_its_questions(self):
        self.client.force_authenticate(user=self.admin)
        url = f'/api/v1/forms/{self.public_form.id}/'
        section = self.public_form.sections.first()
        question = section.questions.first()
        new_question = {'question_text': 'Late question', 'question_type': 'TEXT'}
        for res in (
            self.client.post(f'{url}sections/', {'title': 'Late', 'weight': 10}, format='json'),
            self.client.post(f'/api/v1/sections/{section.id}/questions/', new_question, format='json'),
            self.client.delete(f'/api/v1/questions/{question.id}/'),
            self.client.delete(f'/api/v1/sections/{section.id}/'),
        ):
            self.assertEqual(res.status_code, 400)
            self.assertIn('Unpublish it', res.data['error'])

        # Unpublishing opens it for changes again
        self.assertEqual(self.client.put(url, {'status': 'DRAFT'}, format='json').status_code, 200)
        self.assertEqual(self.client.post(f'/api/v1/sections/{section.id}/questions/', new_question,
                                          format='json').status_code, 201)
