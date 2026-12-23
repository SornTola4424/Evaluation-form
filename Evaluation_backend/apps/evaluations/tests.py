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
        # Only a draft in a cycle that still takes answers can be saved
        evaluation = Evaluation.objects.filter(
            status__in=['DRAFT', 'RETURNED'], assignment__cycle__status__in=['OPEN', 'IN_REVIEW', 'CALIBRATION']
        ).first()
        if evaluation is None:
            self.skipTest("needs a draft evaluation in an open cycle")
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


class MultiChoiceAnswerTestCase(TestCase):
    """A multiple-choice question keeps every ticked option, one EVALUATION_ANSWERS row each."""

    def setUp(self):
        from apps.forms.models import FormQuestion
        self.question = FormQuestion.objects.filter(question_type='MULTI_CHOICE').select_related(
            'section__form').first()
        self.evaluation = Evaluation.objects.first()
        if self.question is None or self.evaluation is None or self.question.options.count() < 2:
            self.skipTest("needs a multiple-choice question with two options, and an evaluation")
        self.option_ids = list(self.question.options.order_by('id').values_list('id', flat=True))

    def _saved_options(self):
        from apps.evaluations.models import EvaluationAnswer
        return sorted(EvaluationAnswer.objects.filter(
            evaluation=self.evaluation, question=self.question).values_list('option_id', flat=True))

    def test_several_options_are_saved_and_replaced(self):
        from django.utils import timezone
        from apps.evaluations.views import save_answers
        first, second = self.option_ids[:2]

        save_answers(self.evaluation, [{'question_id': self.question.id, 'option_ids': [first, second],
                                        'comment_text': 'why'}], timezone.now())
        self.assertEqual(self._saved_options(), [first, second])

        # Unticking an option removes its row
        save_answers(self.evaluation, [{'question_id': self.question.id, 'option_ids': [second]}],
                     timezone.now())
        self.assertEqual(self._saved_options(), [second])

    def test_validation(self):
        from rest_framework.exceptions import ValidationError
        from apps.forms.models import FormQuestion
        from apps.evaluations.services.validation import validate_answers
        form = self.question.section.form
        validate_answers(form, [{'question_id': self.question.id, 'option_ids': self.option_ids[:2]}])

        foreign = FormQuestion.objects.exclude(section__form=form).filter(options__isnull=False).first()
        if foreign is not None:
            other_option = foreign.options.first().id
            with self.assertRaises(ValidationError):
                validate_answers(form, [{'question_id': self.question.id, 'option_ids': [other_option]}])

        single = FormQuestion.objects.filter(question_type='SINGLE_CHOICE').first()
        if single is not None and single.options.count() >= 2:
            two = list(single.options.values_list('id', flat=True)[:2])
            with self.assertRaises(ValidationError):
                validate_answers(single.section.form, [{'question_id': single.id, 'option_ids': two}])
