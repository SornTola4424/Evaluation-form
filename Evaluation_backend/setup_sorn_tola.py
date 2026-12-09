import os
import sys
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.utils import timezone
from apps.accounts.models import User
from apps.organization.models import OrgUnit, Position, UserOrgMembership
from apps.forms.models import EvaluationForm, FormSection, FormQuestion, RatingScale, Competency
from apps.cycles.models import EvaluationCycle, EvaluationType
from apps.evaluations.models import EvaluationAssignment, Evaluation, EvaluationAnswer, AssignmentStatus, EvaluationStatus
from apps.results.models import EvaluationResult, CompetencyResult, ResultStatus

def setup_user_appraisal_data(user: User):
    admin = User.objects.filter(is_superuser=True).first() or User.objects.first()
    org = OrgUnit.objects.first()
    pos = Position.objects.first()
    scale = RatingScale.objects.first()
    eval_type = EvaluationType.objects.first()
    cycle = EvaluationCycle.objects.filter(status='PUBLISHED').first() or EvaluationCycle.objects.first()

    name = user.get_full_name() or user.username
    print(f"\n>>> Setting up complete evaluation dataset for: {name} (ID: {user.id}, Username: {user.username}) <<<")

    # 1. Org Membership
    m, _ = UserOrgMembership.objects.get_or_create(user=user, defaults={
        'org_unit': org,
        'position': pos,
        'manager': admin,
        'is_primary': True,
        'start_date': timezone.now().date()
    })
    m.org_unit = org
    m.position = pos
    m.manager = admin
    m.save()
    print("  [OK] Org Membership configured.")

    # 2. Evaluation Form created by this user
    form_code = f"FORM-{user.username.upper()[:8]}-2026"
    form, created = EvaluationForm.objects.get_or_create(code=form_code, defaults={
        'name': f"{name} - Annual Academic & Performance Review 2026",
        'description': f"Comprehensive evaluation form authored by {name} for performance review and student feedback.",
        'created_by': user,
        'evaluation_type': eval_type,
        'default_scale': scale,
        'status': 'PUBLISHED',
        'total_weight': 100,
        'version': 1
    })
    if not created:
        form.created_by = user
        form.status = 'PUBLISHED'
        form.name = f"{name} - Annual Academic & Performance Review 2026"
        form.save()

    # Sections & Questions
    sec1, _ = FormSection.objects.get_or_create(form=form, sort_order=1, defaults={
        'title': 'Instructional Quality & Course Delivery',
        'title_km': 'គុណភាពនៃការបង្រៀន និងការរៀបចំមេរៀន',
        'weight': 50,
    })
    q1, _ = FormQuestion.objects.get_or_create(section=sec1, sort_order=1, defaults={
        'question_text': 'Demonstrates subject matter expertise and communicates complex topics effectively.',
        'question_text_km': 'បង្ហាញនូវជំនាញវិជ្ជាជីវៈខ្ពស់ និងការប្រាស្រ័យទាក់ទងយ៉ាងច្បាស់លាស់',
        'question_type': 'RATING',
        'weight': 25,
        'is_required': True,
        'is_scored': True
    })
    q2, _ = FormQuestion.objects.get_or_create(section=sec1, sort_order=2, defaults={
        'question_text': 'Course curriculum, learning materials, and practical guidelines are up-to-date and thorough.',
        'question_text_km': 'កម្រងមេរៀន ឯកសារយោង និងការណែនាំអនុវត្តមានភាពពេញលេញ និងទាន់សម័យ',
        'question_type': 'RATING',
        'weight': 25,
        'is_required': True,
        'is_scored': True
    })

    sec2, _ = FormSection.objects.get_or_create(form=form, sort_order=2, defaults={
        'title': 'Mentorship, Practical Labs & Professionalism',
        'title_km': 'ការណែនាំ ការអនុវត្តផ្ទាល់ និងក្រមសីលធម៌វិជ្ជាជីវៈ',
        'weight': 50,
    })
    q3, _ = FormQuestion.objects.get_or_create(section=sec2, sort_order=1, defaults={
        'question_text': 'Provides constructive mentorship, continuous feedback, and active student support.',
        'question_text_km': 'ផ្តល់នូវការណែនាំប្រកបដោយការស្ថាបនា ការវាយតម្លៃបន្ត និងការគាំទ្រយ៉ាងសកម្ម',
        'question_type': 'RATING',
        'weight': 25,
        'is_required': True,
        'is_scored': True
    })
    q4, _ = FormQuestion.objects.get_or_create(section=sec2, sort_order=2, defaults={
        'question_text': 'Key achievements and highlights of work delivered during this academic cycle.',
        'question_text_km': 'សមិទ្ធផលសំខាន់ៗ និងចំនុចលេចធ្លោនៃការងារដែលសម្រេចបានក្នុងវដ្តនេះ',
        'question_type': 'TEXT',
        'weight': 25,
        'is_required': False,
        'is_scored': False
    })
    print(f"  [OK] Evaluation Form (ID: {form.id}, Code: {form.code}) ready.")

    # 3. Synchronize real Evaluation Result from actual submitted evaluations
    from apps.results.services import sync_user_evaluation_results
    sync_user_evaluation_results(user)
    res = EvaluationResult.objects.filter(evaluatee=user).first()
    if res:
        print(f"  [OK] Real Evaluation Result synced: Score={res.final_score}/5.0, Grade={res.final_grade}, Responses={res.response_count}")
    else:
        print("  [INFO] No evaluations submitted yet for this user. Starts clean.")

    # 4. Evaluation Assignment for this user as Evaluator (in My Evaluations)
    assign, _ = EvaluationAssignment.objects.get_or_create(
        cycle=cycle,
        form=form,
        evaluator=user,
        evaluatee=admin,
        relationship_type='STUDENT',
        defaults={
            'status': AssignmentStatus.PENDING,
            'assigned_by': admin,
            'due_date': timezone.now().date() + timezone.timedelta(days=14),
        }
    )
    print("  [OK] Evaluator assignment created (appears in 'My Evaluations').")
    print(f"Finished dataset setup for {name}!")

def main():
    target_users = []

    # If specific user ID or username passed as command line argument
    if len(sys.argv) > 1:
        arg = sys.argv[1].strip()
        if arg.isdigit():
            u = User.objects.filter(id=int(arg)).first()
        else:
            u = User.objects.filter(username=arg).first() or User.objects.filter(email=arg).first()
        if u:
            target_users.append(u)
        else:
            print(f"User '{arg}' not found in database.")
            return

    # Default: automatically set up for Sorn Tola (47) AND dddd vao (51)
    if not target_users:
        u47 = User.objects.filter(id=47).first()
        u51 = User.objects.filter(id=51).first()
        if u47:
            target_users.append(u47)
        if u51:
            target_users.append(u51)

    for u in target_users:
        setup_user_appraisal_data(u)

    print("\n========================================================")
    print("ALL TARGET USER ACCOUNTS ARE FULLY CONFIGURED WITH RESULTS!")
    print("========================================================")

if __name__ == '__main__':
    main()
