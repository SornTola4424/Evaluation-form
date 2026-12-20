from django.test import TestCase
from django.utils import timezone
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


class ReviewWorkflowTests(TestCase):
    """A whole review cycle, from choosing the form to the employee's appeal."""

    def setUp(self):
        from apps.forms.models import RatingScale, EvaluationForm, FormSection, FormQuestion
        from apps.cycles.models import EvaluationType
        from apps.organization.models import OrgUnit, UserOrgMembership

        def make_user(name, **extra):
            return User.objects.create_user(
                username=f'wf_{name}', email=f'wf_{name}@example.com', password='Passw0rd!x',
                first_name=name.title(), last_name='Test', **extra
            )

        self.admin = make_user('hr', is_staff=True)
        self.boss = make_user('boss')
        self.employee = make_user('employee')
        self.outsider = make_user('outsider')

        unit = OrgUnit.objects.create(code='WF-UNIT', name='Workflow Unit', unit_type='DEPARTMENT')
        today = timezone.now().date()
        UserOrgMembership.objects.create(user=self.boss, org_unit=unit, is_primary=True, start_date=today)
        UserOrgMembership.objects.create(
            user=self.employee, org_unit=unit, manager=self.boss, is_primary=True, start_date=today
        )

        self.eval_type = EvaluationType.objects.first()
        scale = RatingScale.objects.get(code='LIKERT_5')
        self.form = EvaluationForm.objects.create(
            code='WF-FORM', name='Workflow Form', evaluation_type=self.eval_type,
            default_scale=scale, status='PUBLISHED', created_by=self.admin,
        )
        section = FormSection.objects.create(form=self.form, title='Work', weight=100, sort_order=1)
        self.questions = [
            FormQuestion.objects.create(
                section=section, question_text=f'Question {n}', question_type='RATING',
                scale=scale, weight=1, is_required=True, is_scored=True, sort_order=n,
            ) for n in (1, 2)
        ]

    def api(self, user, method, path, data=None):
        client = APIClient()
        if user:
            client.force_authenticate(user=user)
        return getattr(client, method)(f'/api/v1/{path}', data, format='json')

    def make_cycle(self, cycle_forms, code='WF-CYCLE'):
        return self.api(self.admin, 'post', 'cycles/', {
            'code': code, 'name': 'Workflow Cycle', 'evaluation_type_id': self.eval_type.id,
            'start_date': '2026-01-01', 'end_date': '2026-12-31', 'cycle_forms': cycle_forms,
            # Keep the cycle to this test's own department, whatever else is in the database
            'org_unit_ids': [self.boss.memberships.first().org_unit_id],
        })

    def answers(self, *ratings):
        return {'answers': [
            {'question_id': q.id, 'rating_value': r} for q, r in zip(self.questions, ratings)
        ]}

    def evaluation_of(self, evaluator, relationship):
        rows = self.api(evaluator, 'get', f'evaluations/my/?cycle_id={self.cycle_id}').data
        return next(r['evaluation_id'] for r in rows if r['relationship_type'] == relationship)

    def run_until_calculated(self):
        res = self.make_cycle([
            {'relationship_type': 'SELF', 'form_id': self.form.id, 'weight_in_final': 25},
            {'relationship_type': 'MANAGER', 'form_id': self.form.id, 'weight_in_final': 75},
        ])
        self.assertEqual(res.status_code, 201, res.data)
        self.cycle_id = res.data['id']
        res = self.api(self.admin, 'post', f'cycles/{self.cycle_id}/generate-assignments/')
        self.assertEqual((res.status_code, res.data.get('assignments_generated')), (200, 3), res.data)

        own = self.evaluation_of(self.employee, 'SELF')
        review = self.evaluation_of(self.boss, 'MANAGER')
        self.assertEqual(self.api(self.employee, 'post', f'evaluations/{own}/submit/', self.answers(5, 5)).status_code, 200)
        self.assertEqual(self.api(self.boss, 'post', f'evaluations/{review}/submit/', self.answers(4, 3)).status_code, 200)

        self.assertEqual(self.api(self.employee, 'get', 'results/my/').data, [])
        self.assertEqual(self.api(self.admin, 'post', f'cycles/{self.cycle_id}/calculate-results/').status_code, 200)
        self.result = EvaluationResult.objects.get(cycle_id=self.cycle_id, evaluatee=self.employee)

    def calibrate(self, user, score):
        return self.api(user, 'post', 'calibration/adjust/', {
            'result_id': self.result.id, 'new_score': score, 'reason': 'Committee decision',
        })

    def test_full_review(self):
        self.run_until_calculated()
        # 5.0 x 25% + 3.5 x 75%
        self.assertEqual(float(self.result.final_score), 3.875)

        # Still hidden from the employee, in every place they could look
        self.assertEqual(self.api(self.employee, 'get', 'results/my/').data, [])
        self.assertEqual(self.api(self.employee, 'get', f'results/{self.result.id}/').status_code, 403)
        report = self.api(self.employee, 'get', 'reports/user-data/').data
        self.assertEqual(report['metrics']['total_results'], 0)
        self.assertEqual(report['metrics']['total_evaluations_received'], 0)

        self.assertEqual(self.calibrate(self.admin, 4.8).status_code, 200)
        res = self.api(self.admin, 'post', f'cycles/{self.cycle_id}/publish-results/')
        self.assertEqual(res.status_code, 400, 'published without approval')
        self.assertEqual(self.api(self.boss, 'post', f'results/{self.result.id}/approve/').status_code, 200)
        self.assertEqual(self.api(self.admin, 'post', f'cycles/{self.cycle_id}/publish-results/').status_code, 200)

        for _ in range(2):  # opening the page must never change the score
            mine = self.api(self.employee, 'get', 'results/my/').data
            self.assertEqual([(float(r['final_score']), r['final_grade']) for r in mine], [(4.8, 'A')])
        self.result.refresh_from_db()
        self.assertEqual(float(self.result.calibrated_score), 4.8)

        from apps.notifications.models import Notification
        link = Notification.objects.get(user=self.employee, template_code='RESULT_PUBLISHED').link_url
        self.assertEqual(link, f'/my-results/{self.result.id}')

        # Final once published, until the employee appeals
        self.assertEqual(self.calibrate(self.admin, 2).status_code, 400)
        res = self.api(self.employee, 'post', f'results/{self.result.id}/appeal/', {'reason': 'Please check question two'})
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(self.calibrate(self.admin, 4.9).status_code, 200)
        self.result.refresh_from_db()
        self.assertEqual((float(self.result.final_score), self.result.status), (4.9, 'PUBLISHED'))
        self.assertEqual(self.result.appeals.get().status, 'UPHELD')

    def publish(self):
        self.run_until_calculated()
        self.assertEqual(self.api(self.boss, 'post', f'results/{self.result.id}/approve/').status_code, 200)
        self.assertEqual(self.api(self.admin, 'post', f'cycles/{self.cycle_id}/publish-results/').status_code, 200)

    def discuss(self, user, **changes):
        return self.api(user, 'put', f'results/{self.result.id}/discussion/', {
            'meeting_at': timezone.now().isoformat(), 'notes': 'Talked about the year',
            'goals': [{'title': 'Lead one project', 'due_date': '2027-06-30'}], **changes,
        })

    def test_discussion_comes_before_acknowledgement(self):
        self.publish()
        path = f'results/{self.result.id}/'
        detail = self.api(self.employee, 'get', path).data
        self.assertTrue(detail['awaiting_discussion'])
        self.assertFalse(detail['can_acknowledge'])
        self.assertEqual(self.api(self.employee, 'post', f'{path}acknowledge/').status_code, 400)

        self.assertEqual(self.discuss(self.employee).status_code, 403)
        self.assertEqual(self.discuss(self.outsider).status_code, 403)
        self.assertEqual(self.api(self.outsider, 'get', f'{path}discussion/').status_code, 403)
        self.assertEqual(self.discuss(self.boss, goals=[]).status_code, 400)
        self.assertEqual(self.discuss(self.boss, meeting_at='2999-01-01T00:00:00Z').status_code, 400)

        self.assertEqual(self.discuss(self.boss).status_code, 200)
        res = self.discuss(self.boss, goals=[{'title': 'Lead two projects'}])  # corrected, not duplicated
        self.assertEqual([g['title'] for g in res.data['goals']], ['Lead two projects'])

        goal = res.data['goals'][0]['id']
        self.assertEqual(self.api(self.outsider, 'patch', f'goals/{goal}/', {'progress_pct': 50}).status_code, 403)
        res = self.api(self.employee, 'patch', f'goals/{goal}/', {'progress_pct': 50})
        self.assertEqual((res.status_code, res.data['status']), (200, 'ON_TRACK'))

        self.assertEqual(self.api(self.employee, 'post', f'{path}acknowledge/').status_code, 200)
        self.assertEqual(self.discuss(self.boss).status_code, 400)
        res = self.api(self.employee, 'post', f'{path}appeal/', {'reason': 'Changed my mind later'})
        self.assertEqual(res.status_code, 400)

    def test_rejected_appeal_keeps_score_and_unblocks_closing(self):
        self.publish()
        path = f'results/{self.result.id}/appeal/'
        close = f'cycles/{self.cycle_id}/close/'
        self.assertEqual(self.api(self.admin, 'post', f'{path}reject/', {'reason': 'Nothing to reject'}).status_code, 400)
        self.assertEqual(self.api(self.employee, 'post', path, {'reason': 'I expected a higher score'}).status_code, 200)
        self.assertEqual(self.api(self.admin, 'post', close).status_code, 400)

        decision = {'reason': 'The evidence supports the score'}
        self.assertEqual(self.api(self.boss, 'post', f'{path}reject/', decision).status_code, 403)
        self.assertEqual(self.api(self.admin, 'post', f'{path}reject/', decision).status_code, 200)
        self.result.refresh_from_db()
        self.assertEqual((float(self.result.final_score), self.result.status), (3.875, 'PUBLISHED'))
        detail = self.api(self.employee, 'get', f'results/{self.result.id}/').data
        self.assertEqual(detail['appeal']['status'], 'REJECTED')
        self.assertEqual(detail['appeal']['resolution'], decision['reason'])

        self.assertEqual(self.api(self.admin, 'post', close).status_code, 200)
        self.assertEqual(self.api(self.admin, 'post', close).status_code, 400)

    def test_peer_and_subordinate_feedback_is_anonymous(self):
        from apps.organization.models import UserOrgMembership
        unit = self.boss.memberships.first().org_unit
        team = [self.employee]
        for n in range(6):
            user = User.objects.create_user(
                username=f'wf_peer{n}', email=f'wf_peer{n}@example.com', password='x', first_name=f'Peer{n}'
            )
            UserOrgMembership.objects.create(
                user=user, org_unit=unit, manager=self.boss, is_primary=True, start_date=timezone.now().date()
            )
            team.append(user)

        res = self.api(self.admin, 'post', 'cycles/', {
            'code': 'WF-360', 'name': 'Workflow 360', 'evaluation_type_id': self.eval_type.id,
            'start_date': '2026-01-01', 'end_date': '2026-12-31', 'org_unit_ids': [unit.id],
            'cycle_forms': [
                {'relationship_type': r, 'form_id': self.form.id, 'weight_in_final': w}
                for r, w in (('SELF', 10), ('MANAGER', 50), ('PEER', 20), ('SUBORDINATE', 20))
            ],
        })
        self.assertEqual(res.status_code, 201, res.data)
        self.cycle_id = res.data['id']
        self.assertEqual([s['org_unit_id'] for s in res.data['scopes']], [unit.id])
        self.assertEqual(self.api(self.admin, 'post', f'cycles/{self.cycle_id}/generate-assignments/').status_code, 200)

        from apps.evaluations.models import EvaluationAssignment
        rows = EvaluationAssignment.objects.filter(cycle_id=self.cycle_id)
        for user in team:  # capped, and nobody is asked more than the others
            self.assertEqual(rows.filter(relationship_type='PEER', evaluatee=user).count(), 5)
            self.assertEqual(rows.filter(relationship_type='PEER', evaluator=user).count(), 5)
        self.assertEqual(rows.filter(relationship_type='SUBORDINATE', evaluatee=self.boss).count(), 7)
        total = rows.count()
        self.assertEqual(self.api(self.admin, 'post', f'cycles/{self.cycle_id}/generate-assignments/').status_code, 200)
        self.assertEqual(rows.count(), total)

        def submit(assignment, score, remark):
            self.api(assignment.evaluator, 'get', f'evaluations/my/?cycle_id={self.cycle_id}')
            assignment.refresh_from_db()
            data = self.answers(score, score)
            data['answers'][0]['comment_text'] = remark
            url = f'evaluations/{assignment.evaluation.id}/submit/'
            res = self.api(assignment.evaluator, 'post', url, {**data, 'overall_comment': remark})
            self.assertEqual(res.status_code, 200, res.data)

        peers = list(rows.filter(relationship_type='PEER', evaluatee=self.employee).order_by('id'))
        submit(rows.get(relationship_type='MANAGER', evaluatee=self.employee), 4, 'from the manager')
        submit(peers[0], 2, 'peer secret')
        submit(peers[1], 2, 'peer secret')
        for a in rows.filter(relationship_type='SUBORDINATE', evaluatee=self.boss)[:2]:
            submit(a, 1, 'subordinate secret')

        # The manager cannot find out who wrote a peer evaluation, nor open or return it
        listed = [r for r in self.api(self.boss, 'get', f'evaluations/team/?cycle_id={self.cycle_id}').data
                  if r['relationship_type'] == 'PEER']
        self.assertTrue(listed)
        self.assertEqual({(r['evaluator_name'], r['evaluation_id'], r['evaluator_id']) for r in listed},
                         {('Anonymous', None, None)})
        evaluation = peers[0].evaluation.id
        self.assertEqual(self.api(self.boss, 'get', f'evaluations/{evaluation}/').status_code, 403)
        res = self.api(self.boss, 'post', f'evaluations/{evaluation}/request-revision/', {'reason': 'Please change'})
        self.assertEqual(res.status_code, 403)
        self.assertEqual(self.api(self.admin, 'get', f'evaluations/{evaluation}/').status_code, 200)

        # Nobody but two subordinates evaluated the manager: there is no score to give yet
        self.assertEqual(self.api(self.admin, 'post', f'cycles/{self.cycle_id}/calculate-results/').status_code, 200)
        only_hidden = EvaluationResult.objects.get(cycle_id=self.cycle_id, evaluatee=self.boss)
        self.assertEqual((only_hidden.status, only_hidden.final_score), ('DRAFT', None))
        submit(rows.get(relationship_type='SELF', evaluatee=self.boss), 3, 'own view')

        def publish():
            self.assertEqual(self.api(self.admin, 'post', f'cycles/{self.cycle_id}/calculate-results/').status_code, 200)
            for r in EvaluationResult.objects.filter(cycle_id=self.cycle_id):
                self.assertEqual(self.api(self.admin, 'post', f'results/{r.id}/approve/').status_code, 200)
            self.assertEqual(self.api(self.admin, 'post', f'cycles/{self.cycle_id}/publish-results/').status_code, 200)

        publish()
        for user, secret, field in ((self.employee, 'peer secret', 'peer_score'),
                                    (self.boss, 'subordinate secret', 'subordinate_score')):
            result = EvaluationResult.objects.get(cycle_id=self.cycle_id, evaluatee=user)
            res = self.api(user, 'get', f'results/{result.id}/')
            self.assertTrue(res.data['is_masked'])
            self.assertIsNone(res.data[field])
            # The hidden answers (2 and 1) must not show through the final score either
            self.assertEqual(float(res.data['final_score']), {self.employee: 4.0, self.boss: 3.0}[user])
            self.assertNotIn(secret, res.content.decode())
            self.assertNotIn(secret, self.api(user, 'get', 'reports/user-data/').content.decode())

        # A third answer makes the group large enough to show, still without names
        submit_after = peers[2]
        from apps.cycles.models import EvaluationCycle
        EvaluationCycle.objects.filter(pk=self.cycle_id).update(status='OPEN')
        submit(submit_after, 2, 'peer secret')
        result = EvaluationResult.objects.get(cycle_id=self.cycle_id, evaluatee=self.employee)
        res = self.api(self.employee, 'get', f'results/{result.id}/')
        self.assertFalse(res.data['is_masked'])
        self.assertEqual(float(res.data['peer_score']), 2.0)
        self.assertIn('peer secret', res.content.decode())
        for peer in peers:
            self.assertNotIn(peer.evaluator.first_name, res.content.decode())

    def test_departments_are_managed_by_hr(self):
        data = {'code': 'WF-SUB', 'name': 'Sub unit', 'unit_type': 'TEAM'}
        self.assertEqual(self.api(self.employee, 'post', 'org-units/', data).status_code, 403)
        parent = self.boss.memberships.first().org_unit
        res = self.api(self.admin, 'post', 'org-units/', {**data, 'parent_id': parent.id})
        self.assertEqual((res.status_code, res.data.get('parent_name')), (201, parent.name), res.data)
        child = res.data['id']
        self.assertEqual(self.api(self.admin, 'post', 'org-units/', data).status_code, 400)
        res = self.api(self.admin, 'patch', f'org-units/{parent.id}/', {'parent_id': child})
        self.assertEqual(res.status_code, 400, 'a unit became its own ancestor')
        self.assertEqual(self.api(self.admin, 'patch', f'org-units/{parent.id}/', {'is_active': False}).status_code, 400)
        self.assertEqual(self.api(self.admin, 'patch', f'org-units/{child}/', {'is_active': False}).status_code, 200)
        res = self.api(self.admin, 'post', 'positions/', {'code': 'WF-POS', 'title': 'Analyst'})
        self.assertEqual(res.status_code, 201, res.data)

    def test_other_users_cannot_see_or_change_scores(self):
        self.run_until_calculated()
        path = f'results/{self.result.id}/'
        for user in (self.outsider, self.employee):
            self.assertEqual(self.api(user, 'get', 'calibration/results/').status_code, 403)
            self.assertEqual(self.calibrate(user, 5).status_code, 403)
            self.assertEqual(self.api(user, 'post', f'{path}approve/').status_code, 403)
            self.assertEqual(self.api(user, 'get', path).status_code, 403)
        self.assertEqual(self.calibrate(self.boss, 5).status_code, 403)
        self.result.refresh_from_db()
        self.assertEqual(float(self.result.final_score), 3.875)

    def test_steps_out_of_order_are_refused(self):
        cycle_id = self.make_cycle([]).data['id']
        for step in ('generate-assignments', 'calculate-results', 'publish-results'):
            res = self.api(self.admin, 'post', f'cycles/{cycle_id}/{step}/')
            self.assertEqual(res.status_code, 400, step)

        self.form.status = 'DRAFT'
        self.form.save()
        res = self.make_cycle([{'relationship_type': 'SELF', 'form_id': self.form.id}], code='WF-CYCLE-2')
        self.assertEqual(res.status_code, 400)

    def test_invalid_answers_are_refused(self):
        self.run_until_calculated()
        evaluation = self.evaluation_of(self.boss, 'SELF')
        url = f'evaluations/{evaluation}/submit/'
        self.assertEqual(self.api(self.boss, 'post', url, self.answers(5)).status_code, 400)
        self.assertEqual(self.api(self.boss, 'post', url, self.answers(99, 5)).status_code, 400)
        res = self.api(self.boss, 'post', url, {'answers': [{'question_id': 999999999, 'rating_value': 5}]})
        self.assertEqual(res.status_code, 400)

    def test_public_responses_stay_out_of_review_cycles(self):
        self.run_until_calculated()
        before = self.form.assignments.filter(cycle_id=self.cycle_id).count()
        res = self.api(None, 'post', f'public/forms/{self.form.id}/submit/', {'guest_name': 'Guest', **self.answers(2, 2)})
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(self.form.assignments.filter(cycle_id=self.cycle_id).count(), before)
        survey = self.api(self.admin, 'get', 'results/my/').data
        self.assertEqual([float(r['final_score']) for r in survey], [2.0])

    def test_unpublished_form_link_stops_working(self):
        link = f'public/forms/{self.form.id}/'
        self.form.status = 'DRAFT'
        self.form.save()
        self.assertEqual(self.api(None, 'get', link).status_code, 403)
        self.assertEqual(self.api(self.employee, 'get', link).status_code, 403)
        self.assertEqual(self.api(self.admin, 'get', link).status_code, 200)  # preview
        for user in (None, self.employee, self.admin):
            self.assertEqual(self.api(user, 'post', f'{link}submit/', self.answers(2, 2)).status_code, 403)

        self.form.status = 'PUBLISHED'
        self.form.save()
        self.assertEqual(self.api(None, 'get', link).status_code, 200)
        self.assertEqual(self.api(None, 'post', f'{link}submit/', self.answers(2, 2)).status_code, 201)

    def test_manager_is_recognised_without_the_manager_role(self):
        self.assertEqual(self.boss.get_role_codes(), [])
        self.assertTrue(self.api(self.boss, 'get', 'users/me/').data['has_team'])
        self.assertFalse(self.api(self.employee, 'get', 'users/me/').data['has_team'])

    def test_reminders_activity_log_and_team_list(self):
        from apps.notifications.models import Notification
        res = self.make_cycle([{'relationship_type': 'SELF', 'form_id': self.form.id, 'weight_in_final': 100}])
        self.cycle_id = res.data['id']
        remind = f'cycles/{self.cycle_id}/remind/'
        self.api(self.admin, 'post', f'cycles/{self.cycle_id}/generate-assignments/')
        own = self.evaluation_of(self.employee, 'SELF')
        self.api(self.employee, 'post', f'evaluations/{own}/submit/', self.answers(5, 5))
        self.assertEqual(self.api(self.boss, 'post', remind).status_code, 403)

        # Only the boss is late, and is not reminded twice in a row
        self.assertEqual(self.api(self.admin, 'post', remind).data['reminded'], 1)
        notice = Notification.objects.get(template_code='DEADLINE_REMINDER', entity_id=self.cycle_id)
        self.assertEqual(notice.user_id, self.boss.id)
        self.assertEqual(self.api(self.admin, 'post', remind).status_code, 400)

        cycle = self.api(self.admin, 'get', f'cycles/{self.cycle_id}/').data
        self.assertEqual((cycle['assignments_count'], cycle['submitted_count']), (2, 1))
        log = self.api(self.admin, 'get', 'admin/audit-logs/').data
        self.assertTrue({'CREATE_CYCLE', 'ASSIGN_EVALUATIONS', 'SEND_REMINDER'} <= {r['action'] for r in log})
        # HR follows everyone's reviews, not only the teachers'
        listed = self.api(self.admin, 'get', f'evaluations/team/?cycle_id={self.cycle_id}').data
        self.assertEqual(len(listed), 2)

        # The reason for a revision goes to the evaluator, never into the text the employee reads
        self.api(self.admin, 'post', f'evaluations/{own}/request-revision/', {'reason': 'Add more detail'})
        detail = self.api(self.employee, 'get', f'evaluations/{own}/').data
        self.assertEqual((detail['revision_note']['text'], detail['improvements']), ('Add more detail', ''))

    def test_organisation_report_is_for_hr_only(self):
        hr = self.api(self.admin, 'get', 'reports/summary/').data
        self.assertTrue(hr['cycles'])
        mine = self.api(self.employee, 'get', 'reports/summary/').data
        for key in ('cycles', 'progress', 'grade_distribution',
                    'unit_competency_averages', 'overdue_assignments', 'forms'):
            self.assertEqual(list(mine[key]), [], key)

    def test_setting_values_are_checked(self):
        key = 'evaluation.min_responses_for_anonymity'
        for value, code in (('0', 400), ('many', 400), ('4', 200)):
            res = self.api(self.admin, 'patch', 'admin/settings/', {'setting_key': key, 'setting_value': value})
            self.assertEqual(res.status_code, code, value)


class LoginRateLimitTests(TestCase):
    def test_limit_is_per_account(self):
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)

        def login(username):
            return APIClient().post(
                '/api/v1/auth/login/', {'username': username, 'password': 'wrong'}, format='json'
            ).status_code

        codes = [login('rate_limit_user_a') for _ in range(6)]
        self.assertNotIn(429, codes[:5])
        self.assertEqual(codes[5], 429)
        self.assertNotEqual(login('rate_limit_user_b'), 429)
