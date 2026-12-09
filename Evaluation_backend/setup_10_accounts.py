import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.utils import timezone
from apps.accounts.models import User, Role, UserRole
from apps.organization.models import OrgUnit, Position, UserOrgMembership
from apps.forms.models import EvaluationForm, FormSection, FormQuestion, RatingScale, Competency
from apps.cycles.models import EvaluationCycle, EvaluationType
from apps.evaluations.models import EvaluationAssignment, Evaluation, AssignmentStatus, EvaluationStatus
from apps.results.models import EvaluationResult, CompetencyResult, ResultStatus

from django.contrib.auth.hashers import make_password

def setup_ten_distinct_accounts():
    print("=================================================================")
    print("SETTING UP 10 DISTINCT USER ACCOUNTS WITH INDEPENDENT DATASETS")
    print("=================================================================")

    admin = User.objects.get(username='admin')
    org = OrgUnit.objects.first()
    pos = Position.objects.first()
    scale = RatingScale.objects.first()
    eval_type = EvaluationType.objects.first()
    cycle = EvaluationCycle.objects.filter(status='PUBLISHED').first() or EvaluationCycle.objects.first()
    competencies = list(Competency.objects.all()[:4])
    evaluator_role = Role.objects.filter(code='EVALUATOR').first()
    evaluatee_role = Role.objects.filter(code='EVALUATEE').first()

    accounts_meta = [
        {
            "num": 1,
            "username": "Tola",
            "email": "sorntola73@gmail.com",
            "first_name": "Sorn",
            "last_name": "Tola",
            "first_name_km": "សន",
            "last_name_km": "តុលា",
            "user_type": "STUDENT",
            "position": "Lead Software Architecture Student",
            "form_code": "FORM-TOLA-2026",
            "form_title": "Sorn Tola - Course & Lecturer Feedback 2026",
            "form_desc": "Student feedback on course lecture clarity, coding practicals, and project guidance.",
            "score": 4.85,
            "grade": "A",
            "rank": 1,
            "radar": [4.9, 4.8, 4.8, 4.9],
            "comment": "Sorn Tola demonstrated exceptional mastery of system architecture, clean code, and database optimization.",
            "task_target": "System Admin"
        },
        {
            "num": 2,
            "username": "dara.sok",
            "email": "dara.sok@example.com",
            "first_name": "Dara",
            "last_name": "Sok",
            "first_name_km": "ដារា",
            "last_name_km": "សុខ",
            "user_type": "STAFF",
            "position": "Senior Frontend Engineer",
            "form_code": "FORM-DARA-UI",
            "form_title": "Dara Sok - UI & Component Accessibility Review",
            "form_desc": "Peer evaluation form focused on frontend performance, responsive design, and UX quality.",
            "score": 4.60,
            "grade": "A",
            "rank": 2,
            "radar": [4.7, 4.5, 4.6, 4.6],
            "comment": "Dara delivers high-quality user interfaces with strong focus on responsive layouts and modern design tokens.",
            "task_target": "Bopha Chan"
        },
        {
            "num": 3,
            "username": "bopha.chan",
            "email": "bopha.chan@example.com",
            "first_name": "Bopha",
            "last_name": "Chan",
            "first_name_km": "បុប្ផា",
            "last_name_km": "ចាន់",
            "user_type": "STAFF",
            "position": "Database & Backend Specialist",
            "form_code": "FORM-BOPHA-DB",
            "form_title": "Bopha Chan - Backend API & Oracle Query Review",
            "form_desc": "Evaluation rubrics for backend API reliability, query tuning, and ACID transaction safety.",
            "score": 4.50,
            "grade": "A",
            "rank": 3,
            "radar": [4.6, 4.7, 4.4, 4.3],
            "comment": "Bopha excels in database schema integrity, relational constraint design, and PL/SQL package development.",
            "task_target": "Vannak Meas"
        },
        {
            "num": 4,
            "username": "manager1",
            "email": "manager1@example.com",
            "first_name": "Vannak",
            "last_name": "Meas",
            "first_name_km": "វណ្ណៈ",
            "last_name_km": "មាស",
            "user_type": "STAFF",
            "position": "Engineering Department Manager",
            "form_code": "FORM-VANNAK-MGMT",
            "form_title": "Vannak Meas - Team Leadership & Goal Alignment 2026",
            "form_desc": "Management review form assessing sprint velocity, team mentorship, and strategic roadmap execution.",
            "score": 4.70,
            "grade": "A",
            "rank": 1,
            "radar": [4.8, 4.6, 4.7, 4.7],
            "comment": "Vannak consistently provides strong team support, transparent roadmap communication, and fair calibration.",
            "task_target": "Chann Vathanak"
        },
        {
            "num": 5,
            "username": "vathanak.chann",
            "email": "vathanak.chann@example.com",
            "first_name": "Vathanak",
            "last_name": "Chann",
            "first_name_km": "វឌ្ឍនៈ",
            "last_name_km": "ចាន់",
            "user_type": "STAFF",
            "position": "Fullstack Web Engineer",
            "form_code": "FORM-VATHANAK-FS",
            "form_title": "Vathanak Chann - Fullstack Delivery & RESTful API Form",
            "form_desc": "Assessment for end-to-end integration across Next.js frontend and Django REST APIs.",
            "score": 4.35,
            "grade": "B",
            "rank": 4,
            "radar": [4.4, 4.3, 4.4, 4.3],
            "comment": "Vathanak shows strong adaptability across the full technology stack and writes well-documented API contracts.",
            "task_target": "Sovann Chea"
        },
        {
            "num": 6,
            "username": "sovann.chea",
            "email": "sovann.chea@example.com",
            "first_name": "Sovann",
            "last_name": "Chea",
            "first_name_km": "សុវណ្ណ",
            "last_name_km": "ជា",
            "user_type": "STAFF",
            "position": "Quality Assurance & Test Automation Lead",
            "form_code": "FORM-SOVANN-QA",
            "form_title": "Sovann Chea - QA Test Coverage & Regression Form",
            "form_desc": "Audit rubric for automated pytest coverage, regression suites, and bug triaging.",
            "score": 4.45,
            "grade": "B",
            "rank": 5,
            "radar": [4.5, 4.6, 4.4, 4.3],
            "comment": "Sovann maintains rigorous test suites, ensuring high code reliability and rapid automated verification.",
            "task_target": "Khemra Pich"
        },
        {
            "num": 7,
            "username": "khemra.pich",
            "email": "khemra.pich@example.com",
            "first_name": "Khemra",
            "last_name": "Pich",
            "first_name_km": "ខេមរា",
            "last_name_km": "ពេជ្រ",
            "user_type": "STAFF",
            "position": "Product Designer & UX Researcher",
            "form_code": "FORM-KHEMRA-UX",
            "form_title": "Khemra Pich - Design System & Usability Form",
            "form_desc": "Evaluation of user journey flows, design system adherence, and bilingual typography readability.",
            "score": 4.55,
            "grade": "A",
            "rank": 3,
            "radar": [4.6, 4.4, 4.7, 4.5],
            "comment": "Khemra crafts intuitive user experiences with high visual polish and great attention to accessibility standards.",
            "task_target": "Mony Seng"
        },
        {
            "num": 8,
            "username": "mony.seng",
            "email": "mony.seng@example.com",
            "first_name": "Mony",
            "last_name": "Seng",
            "first_name_km": "មុនី",
            "last_name_km": "សេង",
            "user_type": "STAFF",
            "position": "Cloud Infrastructure & DevOps Engineer",
            "form_code": "FORM-MONY-OPS",
            "form_title": "Mony Seng - CI/CD Pipeline & Docker Deployment Form",
            "form_desc": "Assessment of continuous deployment, system uptime, and containerization performance.",
            "score": 4.65,
            "grade": "A",
            "rank": 2,
            "radar": [4.7, 4.7, 4.5, 4.7],
            "comment": "Mony keeps deployment pipelines reliable, automated, and secure with near-zero build downtime.",
            "task_target": "Rathana Lim"
        },
        {
            "num": 9,
            "username": "rathana.lim",
            "email": "rathana.lim@example.com",
            "first_name": "Rathana",
            "last_name": "Lim",
            "first_name_km": "រតនា",
            "last_name_km": "លីម",
            "user_type": "STAFF",
            "position": "Data Analyst & Business Intelligence Specialist",
            "form_code": "FORM-RATHANA-BI",
            "form_title": "Rathana Lim - Statistical Analysis & Reporting Form",
            "form_desc": "Evaluation criteria for metric modeling, distribution curves, and executive report accuracy.",
            "score": 4.30,
            "grade": "B",
            "rank": 6,
            "radar": [4.4, 4.4, 4.2, 4.2],
            "comment": "Rathana generates clear, actionable data dashboards and accurately interprets complex evaluation metrics.",
            "task_target": "Pisey Keo"
        },
        {
            "num": 10,
            "username": "pisey.keo",
            "email": "pisey.keo@example.com",
            "first_name": "Pisey",
            "last_name": "Keo",
            "first_name_km": "ពិសី",
            "last_name_km": "កែវ",
            "user_type": "TEACHER",
            "position": "Senior Computer Science Lecturer",
            "form_code": "FORM-PISEY-EDU",
            "form_title": "Pisey Keo - Course Curriculum & Student Engagement Form",
            "form_desc": "Academic peer review form for course curriculum rigor, student office hours, and mentorship.",
            "score": 4.80,
            "grade": "A",
            "rank": 1,
            "radar": [4.8, 4.9, 4.7, 4.8],
            "comment": "Pisey is a beloved educator who fosters deep intellectual curiosity and guides students toward engineering excellence.",
            "task_target": "Sorn Tola"
        }
    ]

    users_created = []

    for item in accounts_meta:
        # 1. Create or update user
        user, u_created = User.objects.get_or_create(username=item["username"], defaults={
            "email": item["email"],
            "password": make_password("password123"),
            "first_name": item["first_name"],
            "last_name": item["last_name"],
            "first_name_km": item["first_name_km"],
            "last_name_km": item["last_name_km"],
            "user_type": item["user_type"],
            "status": "ACTIVE",
            "is_active": True,
            "language": "en",
            "timezone": "Asia/Phnom_Penh",
            "phone": f"+855 12 {item['num']:03d} {item['num']*11:03d}"
        })
        user.set_password("password123")
        user.first_name = item["first_name"]
        user.last_name = item["last_name"]
        user.first_name_km = item["first_name_km"]
        user.last_name_km = item["last_name_km"]
        user.email = item["email"]
        user.user_type = item["user_type"]
        user.is_active = True
        user.save()

        # Roles
        if evaluator_role:
            UserRole.objects.get_or_create(user=user, role=evaluator_role, org_unit=org)
        if evaluatee_role:
            UserRole.objects.get_or_create(user=user, role=evaluatee_role, org_unit=org)

        # Org Membership
        m, _ = UserOrgMembership.objects.get_or_create(user=user, defaults={
            'org_unit': org,
            'position': pos,
            'manager': admin,
            'is_primary': True,
            'start_date': timezone.now().date()
        })

        # 2. Distinct Evaluation Form created by THIS user
        form, f_created = EvaluationForm.objects.get_or_create(code=item["form_code"], defaults={
            "name": item["form_title"],
            "description": item["form_desc"],
            "created_by": user,
            "evaluation_type": eval_type,
            "default_scale": scale,
            "status": "PUBLISHED",
            "total_weight": 100,
            "version": 1
        })
        form.name = item["form_title"]
        form.description = item["form_desc"]
        form.created_by = user
        form.status = "PUBLISHED"
        form.save()

        # Create 2 custom sections for this form
        sec1, _ = FormSection.objects.get_or_create(form=form, sort_order=1, defaults={
            "title": f"{item['first_name']}'s Core Technical Focus",
            "title_km": f"ការផ្តោតសំខាន់លើបច្ចេកទេសរបស់ {item['first_name_km']}",
            "weight": 50,
        })
        q1, _ = FormQuestion.objects.get_or_create(section=sec1, sort_order=1, defaults={
            "question_text": f"Demonstrates high competence and domain mastery in {item['position']}.",
            "question_type": "RATING",
            "weight": 25,
            "is_required": True,
            "is_scored": True
        })
        q2, _ = FormQuestion.objects.get_or_create(section=sec1, sort_order=2, defaults={
            "question_text": "Delivers milestones reliably according to scheduled sprint commitments.",
            "question_type": "RATING",
            "weight": 25,
            "is_required": True,
            "is_scored": True
        })

        sec2, _ = FormSection.objects.get_or_create(form=form, sort_order=2, defaults={
            "title": f"{item['first_name']}'s Collaboration & Impact",
            "title_km": f"កិច្ចសហការ និងឥទ្ធិពលការងាររបស់ {item['first_name_km']}",
            "weight": 50,
        })
        q3, _ = FormQuestion.objects.get_or_create(section=sec2, sort_order=1, defaults={
            "question_text": "Effectively collaborates, communicates blockers, and supports peers.",
            "question_type": "RATING",
            "weight": 25,
            "is_required": True,
            "is_scored": True
        })
        q4, _ = FormQuestion.objects.get_or_create(section=sec2, sort_order=2, defaults={
            "question_text": "Key accomplishments and suggestions for continuous professional development:",
            "question_type": "TEXT",
            "weight": 25,
            "is_required": False,
            "is_scored": False
        })

        # 3. Evaluation Result FOR THIS USER (as evaluatee)
        res, _ = EvaluationResult.objects.get_or_create(cycle=cycle, evaluatee=user, defaults={
            "calculated_score": item["score"] - 0.05,
            "calibrated_score": item["score"],
            "final_score": item["score"],
            "final_grade": item["grade"],
            "rank_in_unit": item["rank"],
            "response_count": 3,
            "status": ResultStatus.PUBLISHED,
            "summary_comment": item["comment"],
            "published_at": timezone.now(),
            "acknowledged_at": timezone.now(),
        })
        res.final_score = item["score"]
        res.final_grade = item["grade"]
        res.rank_in_unit = item["rank"]
        res.status = ResultStatus.PUBLISHED
        res.summary_comment = item["comment"]
        res.save()

        # Competency results for this user
        for idx, comp in enumerate(competencies):
            r_val = item["radar"][idx % len(item["radar"])]
            cr, _ = CompetencyResult.objects.get_or_create(result=res, competency=comp, relationship_type='OVERALL', defaults={
                "avg_score": r_val,
                "response_count": 3
            })
            cr.avg_score = r_val
            cr.save()

        # 4. Evaluation Assignment (task to complete in My Evaluations)
        assign, _ = EvaluationAssignment.objects.get_or_create(
            cycle=cycle,
            form=form,
            evaluator=user,
            evaluatee=admin,
            relationship_type='PEER',
            defaults={
                "status": AssignmentStatus.PENDING,
                "assigned_by": admin,
                "due_date": timezone.now().date() + timezone.timedelta(days=14),
            }
        )

        users_created.append({
            "num": item["num"],
            "name": f"{item['first_name']} {item['last_name']}",
            "username": item["username"],
            "email": item["email"],
            "password": "password123",
            "position": item["position"],
            "form": item["form_title"],
            "form_code": item["form_code"],
            "score": item["score"],
            "grade": item["grade"],
        })

        print(f"[{item['num']}/10] Ready: {item['first_name']} {item['last_name']} ({item['username']}) - Form: {item['form_code']}, Score: {item['score']} ({item['grade']})")

    print("\n=================================================================")
    print("ALL 10 ACCOUNTS CREATED & POPULATED WITH 100% DISTINCT DATASETS!")
    print("=================================================================")

if __name__ == '__main__':
    setup_ten_distinct_accounts()
