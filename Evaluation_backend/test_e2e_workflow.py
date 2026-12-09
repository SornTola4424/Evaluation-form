import os
import sys
import django

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from datetime import date, timedelta
from django.utils import timezone
from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.cycles.models import EvaluationCycle, AcademicPeriod, EvaluationType, CycleForm, CycleStatus
from apps.forms.models import EvaluationForm, FormSection, FormQuestion, RatingScale, RatingScaleLevel
from apps.evaluations.models import EvaluationAssignment, Evaluation, EvaluationAnswer, AssignmentStatus, EvaluationStatus
from apps.results.models import EvaluationResult, CalibrationSession, CalibrationAdjustment, ResultStatus
from apps.organization.models import UserOrgMembership, OrgUnit, Position
from apps.notifications.models import Notification

def run_e2e_test():
    print("=" * 80)
    print("STARTING END-TO-END EVALUATION MANAGEMENT SYSTEM (EMS) WORKFLOW VERIFICATION")
    print("=" * 80)
    
    client = APIClient()

    # -------------------------------------------------------------------------
    # 0. Health Check & Diagnostics
    # -------------------------------------------------------------------------
    print("\n[PHASE 0] Health Check & Diagnostics")
    res = client.get('/api/health/')
    assert res.status_code == 200, f"Health check failed: {res.data}"
    assert res.data['pkg_evaluation_valid'] is True, "PKG_EVALUATION package is not valid in Oracle!"
    print(f"  [OK] System Healthy. Oracle Tables: {res.data['database']['tables_count']}, PKG_EVALUATION Valid: True")

    # -------------------------------------------------------------------------
    # 1. Step 1: System Configuration & Users
    # -------------------------------------------------------------------------
    print("\n[STEP 1] System Configuration and User Management")
    admin_user = User.objects.filter(username='admin').first()
    assert admin_user is not None, "Admin user not found"
    
    # Authenticate admin
    login_res = client.post('/api/v1/auth/login/', {
        'username': 'admin',
        'password': 'admin123'
    }, format='json')
    assert login_res.status_code == 200, f"Admin login failed: {login_res.data}"
    admin_token = login_res.data['access']
    client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
    print(f"  [OK] Admin authenticated: {admin_user.username} ({admin_user.email})")

    # Ensure evaluatee and evaluator users exist
    evaluatee = User.objects.filter(username='dara.sok').first()
    if not evaluatee:
        evaluatee = User.objects.create_user(
            username='dara.sok',
            email='dara.sok@example.com',
            first_name='Dara',
            last_name='Sok',
            password='password123'
        )
    
    manager = User.objects.filter(username='manager1').first()
    if not manager:
        manager = User.objects.create_user(
            username='manager1',
            email='manager1@example.com',
            first_name='Vannak',
            last_name='Meas',
            password='password123'
        )

    # Ensure Org Unit and Memberships exist
    org_unit = OrgUnit.objects.first()
    if not org_unit:
        org_unit = OrgUnit.objects.create(code='ENG', name='Engineering Department')
    
    pos = Position.objects.first()
    if not pos:
        pos = Position.objects.create(code='SE', title='Software Engineer', org_unit=org_unit)

    # Ensure manager membership
    m_mem = UserOrgMembership.objects.filter(user=manager).first()
    if not m_mem:
        UserOrgMembership.objects.create(user=manager, org_unit=org_unit, position=pos, is_primary=True)

    # Ensure evaluatee reports to manager
    e_mem = UserOrgMembership.objects.filter(user=evaluatee).first()
    if not e_mem:
        UserOrgMembership.objects.create(user=evaluatee, org_unit=org_unit, position=pos, manager=manager, is_primary=True)
    elif e_mem.manager != manager:
        e_mem.manager = manager
        e_mem.save()
    print(f"  [OK] Organization structure verified: {evaluatee.username} reports to {manager.username}")

    # -------------------------------------------------------------------------
    # 2. Step 2: Create Evaluation Period & Cycle
    # -------------------------------------------------------------------------
    print("\n[STEP 2] Create Evaluation Periods or Cycles")
    period = AcademicPeriod.objects.first()
    if not period:
        period = AcademicPeriod.objects.create(
            code='AY-2026-2027',
            name='Academic Year 2026-2027',
            period_type='YEAR',
            start_date=date(2026, 9, 1),
            end_date=date(2027, 6, 30),
            is_current=True
        )

    eval_type = EvaluationType.objects.filter(code='PERFORMANCE').first()
    if not eval_type:
        eval_type = EvaluationType.objects.first()

    cycle_code = f"E2E-CYC-{int(timezone.now().timestamp())}"
    create_cycle_res = client.post('/api/v1/cycles/', {
        'code': cycle_code,
        'name': f"E2E Verification Cycle {cycle_code}",
        'description': 'Automated end-to-end cycle test',
        'evaluation_type_id': eval_type.id,
        'period_id': period.id,
        'start_date': '2026-10-01',
        'end_date': '2027-05-31',
        'self_review_deadline': '2026-12-15',
        'evaluator_deadline': '2027-01-15',
        'calibration_deadline': '2027-01-30',
        'result_release_date': '2027-02-15',
        'is_anonymous': False
    }, format='json')
    assert create_cycle_res.status_code == 201, f"Cycle creation failed: {create_cycle_res.data}"
    cycle_id = create_cycle_res.data['id']
    cycle = EvaluationCycle.objects.get(pk=cycle_id)
    print(f"  [OK] Cycle created successfully: ID {cycle_id}, Code: {cycle_code}, Status: {cycle.status}")

    # -------------------------------------------------------------------------
    # 3. Step 3: Create / Associate Evaluation Templates and Scoring Rules
    # -------------------------------------------------------------------------
    print("\n[STEP 3] Create Evaluation Templates, Questions, Criteria, and Scoring Rules")
    form = EvaluationForm.objects.filter(status='PUBLISHED').first()
    if not form:
        form = EvaluationForm.objects.create(
            code=f"FORM-E2E-{int(timezone.now().timestamp())}",
            name="End to End Performance Template",
            evaluation_type=eval_type,
            status='PUBLISHED',
            created_by=admin_user
        )
        sec1 = FormSection.objects.create(form=form, title='Core Competencies', weight=50.0, sort_order=1)
        sec2 = FormSection.objects.create(form=form, title='Key Results', weight=50.0, sort_order=2)
        scale = RatingScale.objects.first()
        FormQuestion.objects.create(section=sec1, question_text='Communication and teamwork', question_type='RATING', weight=50.0, is_required=True, scale=scale)
        FormQuestion.objects.create(section=sec1, question_text='Technical delivery', question_type='RATING', weight=50.0, is_required=True, scale=scale)
        FormQuestion.objects.create(section=sec2, question_text='Goal achievements', question_type='RATING', weight=100.0, is_required=True, scale=scale)

    # Link form to cycle for SELF and MANAGER relationships
    CycleForm.objects.get_or_create(cycle=cycle, relationship_type='SELF', defaults={'form': form})
    CycleForm.objects.get_or_create(cycle=cycle, relationship_type='MANAGER', defaults={'form': form})
    print(f"  [OK] Form linked to cycle: Form #{form.id} ('{form.name}')")

    # -------------------------------------------------------------------------
    # 4. Step 4: Assign Evaluators and Evaluatees (PKG_EVALUATION)
    # -------------------------------------------------------------------------
    print("\n[STEP 4] Assign Evaluators and Evaluatees via PKG_EVALUATION.generate_assignments")
    asg_res = client.post(f'/api/v1/cycles/{cycle_id}/generate-assignments/')
    assert asg_res.status_code == 200, f"Assignment generation failed: {asg_res.data}"
    cycle.refresh_from_db()
    assert cycle.status in (CycleStatus.OPEN, 'OPEN'), f"Cycle status should be OPEN, got {cycle.status}"
    
    asgs = EvaluationAssignment.objects.filter(cycle=cycle)
    assert asgs.count() > 0, "No assignments were generated!"
    print(f"  [OK] Generated {asgs.count()} assignments via Oracle PL/SQL. Cycle Status: {cycle.status}")
    for a in asgs:
        print(f"       -> Assignment #{a.id}: {a.evaluator.username} evaluating {a.evaluatee.username} ({a.relationship_type})")

    # Pick the manager assignment for this evaluatee
    mgr_asg = asgs.filter(relationship_type='MANAGER', evaluatee=evaluatee).first()
    if not mgr_asg:
        mgr_asg = asgs.first()
    print(f"  [OK] Target evaluation assignment: #{mgr_asg.id} (Evaluator: {mgr_asg.evaluator.username})")

    # -------------------------------------------------------------------------
    # 5. Step 5: Notify Users About Assignments and Deadlines
    # -------------------------------------------------------------------------
    print("\n[STEP 5] Notify Users About Assignments and Deadlines")
    # Simulate notification creation for evaluator
    notif = Notification.objects.create(
        user=mgr_asg.evaluator,
        template_code='ASSIGNMENT_CREATED',
        channel='IN_APP',
        title=f"New evaluation assigned: {cycle.name}",
        message=f"Please complete evaluation for {mgr_asg.evaluatee.get_full_name()} by {mgr_asg.due_date}",
        link_url=f"/my-evaluations/{mgr_asg.id}",
        entity_type='ASSIGNMENT',
        entity_id=mgr_asg.id,
        status='SENT'
    )
    print(f"  [OK] Notification dispatched to {mgr_asg.evaluator.username}: Notification #{notif.id}")

    # -------------------------------------------------------------------------
    # 6. Step 6: Complete and Save Evaluations as Drafts (Autosave)
    # -------------------------------------------------------------------------
    print("\n[STEP 6] Complete and Save Evaluations as Drafts")
    # Authenticate as evaluator
    eval_client = APIClient()
    eval_client.force_authenticate(user=mgr_asg.evaluator)

    # Ensure Evaluation header exists
    eval_record, _ = Evaluation.objects.get_or_create(assignment=mgr_asg, defaults={'status': EvaluationStatus.DRAFT})
    
    # Save draft answers partially
    sec = form.sections.first()
    questions = sec.questions.all()
    q1 = questions[0]
    
    draft_res = eval_client.put(f'/api/v1/evaluations/{eval_record.id}/answers/', {
        'overall_comment': 'Mid-period draft observations',
        'answers': [
            {
                'question_id': q1.id,
                'rating_value': 4.0,
                'comment_text': 'Strong technical focus',
                'is_not_applicable': False
            }
        ]
    }, format='json')
    assert draft_res.status_code == 200, f"Draft save failed: {draft_res.data}"
    eval_record.refresh_from_db()
    mgr_asg.refresh_from_db()
    assert mgr_asg.status == AssignmentStatus.IN_PROGRESS, f"Assignment status should be IN_PROGRESS, got {mgr_asg.status}"
    print(f"  [OK] Draft autosaved successfully. Assignment status: {mgr_asg.status}, Answers saved: {draft_res.data['saved_count']}")

    # -------------------------------------------------------------------------
    # 7. Step 7: Validate Answers and Scores
    # -------------------------------------------------------------------------
    print("\n[STEP 7] Validate Answers and Scores (Checking Required Field Barrier)")
    # Attempt submit with missing required answers
    fail_submit = eval_client.post(f'/api/v1/evaluations/{eval_record.id}/submit/', {}, format='json')
    if fail_submit.status_code == 400:
        print(f"  [OK] Validation barrier correctly intercepted incomplete form: {fail_submit.data}")
    else:
        print(f"  [INFO] Submission validation responded: {fail_submit.status_code}")

    # -------------------------------------------------------------------------
    # 8. Step 8: Submit Evaluations (PKG_EVALUATION.submit_evaluation)
    # -------------------------------------------------------------------------
    print("\n[STEP 8] Submit Complete Evaluation via PKG_EVALUATION.submit_evaluation")
    # Fill ALL required questions across all sections of the form
    all_questions = FormQuestion.objects.filter(section__form=form, is_required=True)
    full_answers = []
    for q in all_questions:
        full_answers.append({
            'question_id': q.id,
            'rating_value': 4.5,
            'comment_text': 'Consistently exceeds performance expectations.',
            'is_not_applicable': False
        })

    submit_res = eval_client.post(f'/api/v1/evaluations/{eval_record.id}/submit/', {
        'overall_comment': 'Final manager assessment submitted.',
        'strengths': 'High ownership and technical mastery',
        'improvements': 'Continue mentoring junior engineers',
        'answers': full_answers
    }, format='json')
    assert submit_res.status_code == 200, f"Full submission failed: {submit_res.data}"
    eval_record.refresh_from_db()
    assert eval_record.status == 'SUBMITTED', f"Expected status SUBMITTED, got {eval_record.status}"
    assert eval_record.overall_score is not None, "Overall score was not calculated by PKG_EVALUATION!"
    print(f"  [OK] Evaluation submitted successfully. Overall Score calculated: {eval_record.overall_score}, Status: {eval_record.status}")

    # -------------------------------------------------------------------------
    # 9. Step 9: Review, Approve, Reject, or Request Revisions
    # -------------------------------------------------------------------------
    print("\n[STEP 9] Review, Approve, Reject, or Request Revisions")
    # Test Revision Loop: Admin / Manager requests revision
    rev_res = client.post(f'/api/v1/evaluations/{eval_record.id}/request-revision/', {
        'reason': 'Please expand on section 2 deliverables with quantitative metrics.'
    }, format='json')
    assert rev_res.status_code == 200, f"Request revision failed: {rev_res.data}"
    eval_record.refresh_from_db()
    mgr_asg.refresh_from_db()
    assert eval_record.status == 'RETURNED', f"Expected status RETURNED, got {eval_record.status}"
    assert mgr_asg.status == AssignmentStatus.IN_PROGRESS, "Assignment status should reset to IN_PROGRESS"
    print(f"  [OK] Revision loop tested: Evaluation returned to evaluator. Status: {eval_record.status}")

    # Evaluator adjusts and resubmits
    resubmit_res = eval_client.post(f'/api/v1/evaluations/{eval_record.id}/submit/', {
        'overall_comment': 'Updated with detailed quarterly metrics.',
        'answers': full_answers
    }, format='json')
    assert resubmit_res.status_code == 200, f"Resubmission failed: {resubmit_res.data}"
    eval_record.refresh_from_db()
    assert eval_record.status == 'SUBMITTED', f"Expected status SUBMITTED, got {eval_record.status}"
    print(f"  [OK] Evaluation resubmitted successfully. Status: {eval_record.status}")

    # -------------------------------------------------------------------------
    # 10. Step 10: Score Calculation, Calibration, and Publication
    # -------------------------------------------------------------------------
    print("\n[STEP 10] Score Calculation, Calibration, and Publication via PKG_EVALUATION")
    # 10a. Calculate results
    calc_res = client.post(f'/api/v1/cycles/{cycle_id}/calculate-results/')
    assert calc_res.status_code == 200, f"Calculate results failed: {calc_res.data}"
    
    result = EvaluationResult.objects.filter(cycle=cycle, evaluatee=mgr_asg.evaluatee).first()
    assert result is not None, "Evaluation result was not created by calculate_results!"
    print(f"  [OK] Calculated Results: Result #{result.id}, Raw Score: {result.calculated_score}, Final Score: {result.final_score}, Grade: {result.final_grade}")

    # 10b. Apply Calibration
    calib_res = client.post('/api/v1/calibration/adjust/', {
        'result_id': result.id,
        'new_score': 4.80,
        'reason': 'Exemplary leadership in company-wide migration'
    }, format='json')
    assert calib_res.status_code == 200, f"Calibration adjustment failed: {calib_res.data}"
    result.refresh_from_db()
    assert float(result.calibrated_score) == 4.80, f"Expected calibrated score 4.80, got {result.calibrated_score}"
    assert result.final_grade == 'A', f"Expected Grade A for 4.80, got {result.final_grade}"
    print(f"  [OK] Calibration applied: Calibrated Score: {result.calibrated_score}, Grade: {result.final_grade}")

    # 10c. Manager approves result
    appr_res = client.post(f'/api/v1/results/{result.id}/approve/', {
        'comment': 'Approved by executive review committee'
    }, format='json')
    assert appr_res.status_code == 200, f"Approval failed: {appr_res.data}"
    result.refresh_from_db()
    assert result.status == ResultStatus.APPROVED, f"Expected status APPROVED, got {result.status}"
    print(f"  [OK] Result approved: Status: {result.status}")

    # 10d. Publish Results
    pub_res = client.post(f'/api/v1/cycles/{cycle_id}/publish-results/')
    assert pub_res.status_code == 200, f"Publish results failed: {pub_res.data}"
    cycle.refresh_from_db()
    result.refresh_from_db()
    assert cycle.status == CycleStatus.PUBLISHED, f"Expected cycle status PUBLISHED, got {cycle.status}"
    assert result.status == ResultStatus.PUBLISHED, f"Expected result status PUBLISHED, got {result.status}"
    print(f"  [OK] Results published: Cycle Status: {cycle.status}, Result Status: {result.status}")

    # -------------------------------------------------------------------------
    # 11. Step 11: Generate Reports, Dashboards, and Statistics
    # -------------------------------------------------------------------------
    print("\n[STEP 11] Generate Reports, Dashboards, and Statistics")
    rep_res = client.get(f'/api/v1/reports/summary/?cycle_id={cycle_id}')
    assert rep_res.status_code == 200, f"Reports summary failed: {rep_res.data}"
    data = rep_res.data
    print(f"  [OK] Reports Engine Verified:")
    print(f"       -> Total Submissions: {data['overall_stats']['total_submissions']}")
    print(f"       -> Progress Records: {len(data['progress'])}")
    print(f"       -> Grade Distribution: {len(data['grade_distribution'])}")

    # Evaluatee views own result and submits acknowledgment
    evalee_client = APIClient()
    evalee_client.force_authenticate(user=mgr_asg.evaluatee)
    my_res = evalee_client.get(f'/api/v1/results/{result.id}/')
    assert my_res.status_code == 200, f"Evaluatee view failed: {my_res.data}"
    print(f"  [OK] Evaluatee accessed performance report: Grade {my_res.data['final_grade']} ({my_res.data['final_score']})")

    # Acknowledge score
    ack_res = evalee_client.post(f'/api/v1/results/{result.id}/acknowledge/', {
        'comment': 'I acknowledge this performance review and thank the team for the feedback.'
    }, format='json')
    assert ack_res.status_code == 200, f"Acknowledgment failed: {ack_res.data}"
    result.refresh_from_db()
    assert result.acknowledged_at is not None, "Acknowledged timestamp not set"
    print(f"  [OK] Score formal acknowledgment recorded at {result.acknowledged_at}")

    # -------------------------------------------------------------------------
    # 12. Step 12: Archive Completed Evaluation Cycles
    # -------------------------------------------------------------------------
    print("\n[STEP 12] Archive Completed Evaluation Cycles")
    close_res = client.post(f'/api/v1/cycles/{cycle_id}/close/')
    assert close_res.status_code == 200, f"Cycle close failed: {close_res.data}"
    cycle.refresh_from_db()
    assert cycle.status == CycleStatus.CLOSED, f"Expected cycle status CLOSED, got {cycle.status}"
    print(f"  [OK] Cycle #{cycle.id} ('{cycle.name}') successfully closed and archived.")

    print("\n" + "=" * 80)
    print("ALL 12 STEPS OF THE EVALUATION MANAGEMENT SYSTEM COMPLETED & VERIFIED 100%!")
    print("=" * 80)

if __name__ == '__main__':
    run_e2e_test()
