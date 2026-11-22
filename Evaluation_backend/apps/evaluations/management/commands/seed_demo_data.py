import os
from decimal import Decimal
from datetime import date, timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.accounts.models import User, Role, UserRole
from apps.organization.models import OrgUnit, Position
from apps.cycles.models import EvaluationType, EvaluationCycle, RelationshipType, AcademicPeriod
from apps.forms.models import (
    RatingScale, RatingScaleLevel, RatingBand, Competency,
    EvaluationForm, FormSection, FormQuestion, QuestionOption,
    FormStatus, QuestionType
)
from apps.evaluations.models import (
    EvaluationAssignment, Evaluation, EvaluationAnswer,
    AssignmentStatus, EvaluationStatus
)
from apps.results.models import (
    EvaluationResult, CompetencyResult, CalibrationSession,
    CalibrationAdjustment, ResultStatus
)

class Command(BaseCommand):
    help = "Seed demo data for evaluation runner, results, and calibration"

    def handle(self, *args, **options):
        self.stdout.write("Seeding demo data...")

        # 1. Org Unit & Position
        eng_dept, _ = OrgUnit.objects.get_or_create(
            code="ENG",
            defaults={"name": "Engineering Department", "unit_type": "DEPARTMENT"}
        )
        lead_pos, _ = Position.objects.get_or_create(
            code="TECH_LEAD",
            defaults={"title": "Tech Lead", "job_level": 4}
        )
        dev_pos, _ = Position.objects.get_or_create(
            code="SR_DEV",
            defaults={"title": "Senior Software Engineer", "job_level": 3}
        )

        # 2. Users
        admin_user = User.objects.filter(username="admin").first()
        if not admin_user:
            admin_user = User.objects.create_superuser(
                username="admin",
                email="admin@example.com",
                password="admin123",
                first_name="System",
                last_name="Admin"
            )

        evaluator = User.objects.filter(username="dara.sok").first()
        if not evaluator:
            evaluator = User.objects.create_user(
                username="dara.sok",
                email="dara.sok@example.com",
                password="password123",
                first_name="Dara",
                last_name="Sok",
                first_name_km="ដារ៉ា",
                last_name_km="សុខ",
                employee_code="EMP-0012"
            )

        evaluatee = User.objects.filter(username="bopha.chan").first()
        if not evaluatee:
            evaluatee = User.objects.create_user(
                username="bopha.chan",
                email="bopha.chan@example.com",
                password="password123",
                first_name="Bopha",
                last_name="Chan",
                first_name_km="បុប្ផា",
                last_name_km="ចាន់",
                employee_code="EMP-0034"
            )

        # 3. Competencies
        comps_data = [
            ("COMM", "Communication", "ទំនាក់ទំនង", "Core"),
            ("TEAM", "Teamwork", "ការធ្វើការជាក្រុម", "Core"),
            ("LEAD", "Leadership", "ភាពជាអ្នកដឹកនាំ", "Leadership"),
            ("TECH", "Technical Skill", "ជំនាញបច្ចេកទេស", "Technical"),
            ("PROB", "Problem Solving", "ការដោះស្រាយបញ្ហា", "Core"),
        ]
        competencies = {}
        for code, name, name_km, cat in comps_data:
            comp, _ = Competency.objects.get_or_create(
                code=code,
                defaults={"name": name, "name_km": name_km, "category": cat, "is_active": True}
            )
            # update km name if needed
            if comp.name_km != name_km:
                comp.name_km = name_km
                comp.save(update_fields=['name_km'])
            competencies[code] = comp

        # 4. Rating Scale & Levels
        scale, _ = RatingScale.objects.get_or_create(
            code="LIKERT_5",
            defaults={"name": "1-5 Likert Scale", "min_value": 1, "max_value": 5, "step": Decimal("1.0")}
        )
        levels_data = [
            (1, "Unsatisfactory", "មិនពេញចិត្ត"),
            (2, "Needs Improvement", "ត្រូវការកែលម្អ"),
            (3, "Meets Expectations", "ស្របតាមការរំពឹងទុក"),
            (4, "Exceeds Expectations", "លើសពីការរំពឹងទុក"),
            (5, "Outstanding", "ល្អប្រសើរខ្លាំង"),
        ]
        for val, lbl, lbl_km in levels_data:
            RatingScaleLevel.objects.get_or_create(
                scale=scale,
                level_value=val,
                defaults={"label": lbl, "label_km": lbl_km, "sort_order": val}
            )

        # 5. Rating Bands
        bands_data = [
            ("A", "Outstanding", Decimal("4.50"), Decimal("5.01"), "#16a34a"),
            ("B", "Exceeds Expectations", Decimal("3.50"), Decimal("4.50"), "#2563eb"),
            ("C", "Meets Expectations", Decimal("2.50"), Decimal("3.50"), "#eab308"),
            ("D", "Needs Improvement", Decimal("1.50"), Decimal("2.50"), "#f97316"),
            ("E", "Unsatisfactory", Decimal("0.00"), Decimal("1.50"), "#ef4444"),
        ]
        for gcode, glabel, min_s, max_s, color in bands_data:
            RatingBand.objects.get_or_create(
                cycle=None,
                grade_code=gcode,
                defaults={"label": glabel, "min_score": min_s, "max_score": max_s, "color_hex": color}
            )

        # 6. Evaluation Type & Cycle
        eval_type, _ = EvaluationType.objects.get_or_create(
            code="PERFORMANCE",
            defaults={"name": "Annual Performance Review", "is_anonymous_default": False}
        )

        today = date.today()
        cycle, _ = EvaluationCycle.objects.get_or_create(
            code="CYC-2026-Q1",
            defaults={
                "name": "2026 Q1 Performance Review",
                "description": "Quarterly performance evaluation for all engineering staff.",
                "evaluation_type": eval_type,
                "start_date": today - timedelta(days=15),
                "end_date": today + timedelta(days=30),
                "evaluator_deadline": today + timedelta(days=15),
                "status": "OPEN",
                "is_anonymous": False,
                "created_by": admin_user,
            }
        )

        # 7. Form, Sections, Questions
        form, _ = EvaluationForm.objects.get_or_create(
            code="FORM-ENG-2026",
            version=1,
            defaults={
                "name": "Engineering Competency Review",
                "description": "Comprehensive engineering evaluation form with competencies and rating anchors.",
                "evaluation_type": eval_type,
                "default_scale": scale,
                "total_weight": Decimal("100.00"),
                "status": FormStatus.PUBLISHED,
                "created_by": admin_user,
                "published_at": timezone.now(),
            }
        )

        sec1, _ = FormSection.objects.get_or_create(
            form=form,
            sort_order=1,
            defaults={
                "title": "Core Professional Competencies",
                "title_km": "សមត្ថភាពវិជ្ជាជីវៈស្នូល",
                "description": "Assess behavioral and collaborative competencies across daily work.",
                "weight": Decimal("50.00")
            }
        )

        sec2, _ = FormSection.objects.get_or_create(
            form=form,
            sort_order=2,
            defaults={
                "title": "Technical Craft & Delivery",
                "title_km": "ជំនាញបច្ចេកទេស និងការអនុវត្តការងារ",
                "description": "Assess engineering quality, code standards, and problem resolution.",
                "weight": Decimal("50.00")
            }
        )

        # Questions in Section 1
        q1, _ = FormQuestion.objects.get_or_create(
            section=sec1,
            sort_order=1,
            defaults={
                "question_text": "Demonstrates clear communication, active listening, and concise documentation.",
                "question_text_km": "បង្ហាញពីការប្រាស្រ័យទាក់ទងច្បាស់លាស់ ការស្តាប់ដោយយកចិត្តទុកដាក់ និងការចងក្រងឯកសារសង្ខេប។",
                "help_text": "Consider written pull request notes, meetings, and team alignment.",
                "question_type": QuestionType.RATING,
                "scale": scale,
                "competency": competencies["COMM"],
                "weight": Decimal("1.0"),
                "is_required": True,
                "is_scored": True,
                "visible_to": "ALL"
            }
        )

        q2, _ = FormQuestion.objects.get_or_create(
            section=sec1,
            sort_order=2,
            defaults={
                "question_text": "Fosters team collaboration, shares knowledge, and supports peers during roadblocks.",
                "question_text_km": "ជំរុញកិច្ចសហការក្នុងក្រុម ចែករំលែកចំណេះដឹង និងជួយគាំទ្រមិត្តរួមការងារ។",
                "help_text": "Evaluates teamwork, mentoring, and cross-discipline collaboration.",
                "question_type": QuestionType.RATING,
                "scale": scale,
                "competency": competencies["TEAM"],
                "weight": Decimal("1.0"),
                "is_required": True,
                "is_scored": True,
                "visible_to": "ALL"
            }
        )

        q3, _ = FormQuestion.objects.get_or_create(
            section=sec1,
            sort_order=3,
            defaults={
                "question_text": "Takes initiative and demonstrates ownership in delivering critical project goals.",
                "question_text_km": "មានគំនិតផ្តួចផ្តើម និងបង្ហាញភាពជាម្ចាស់ការក្នុងការសម្រេចគោលដៅសំខាន់ៗ។",
                "help_text": "Evaluates leadership qualities and independent drive.",
                "question_type": QuestionType.RATING,
                "scale": scale,
                "competency": competencies["LEAD"],
                "weight": Decimal("1.0"),
                "is_required": True,
                "is_scored": True,
                "visible_to": "ALL"
            }
        )

        # Questions in Section 2
        q4, _ = FormQuestion.objects.get_or_create(
            section=sec2,
            sort_order=1,
            defaults={
                "question_text": "Writes high-quality, resilient, well-tested code following best practices.",
                "question_text_km": "សរសេរកូដប្រកបដោយគុណភាពខ្ពស់ រឹងមាំ និងមានការធ្វើតេស្តត្រឹមត្រូវ។",
                "help_text": "Examines code review comments, test coverage, and maintainability.",
                "question_type": QuestionType.RATING,
                "scale": scale,
                "competency": competencies["TECH"],
                "weight": Decimal("1.0"),
                "is_required": True,
                "is_scored": True,
                "visible_to": "ALL"
            }
        )

        q5, _ = FormQuestion.objects.get_or_create(
            section=sec2,
            sort_order=2,
            defaults={
                "question_text": "Identifies root causes and implements robust, scalable solutions.",
                "question_text_km": "កំណត់រកមូលហេតុដើម និងបង្កើតដំណោះស្រាយដែលរឹងមាំនិងអាចពង្រីកបាន។",
                "help_text": "Focuses on analytical depth, troubleshooting, and architectural soundness.",
                "question_type": QuestionType.RATING,
                "scale": scale,
                "competency": competencies["PROB"],
                "weight": Decimal("1.0"),
                "is_required": True,
                "is_scored": True,
                "visible_to": "ALL"
            }
        )

        q6, _ = FormQuestion.objects.get_or_create(
            section=sec2,
            sort_order=3,
            defaults={
                "question_text": "Qualitative Feedback: Highlight notable achievements and specific areas for growth.",
                "question_text_km": "មតិយោបល់គុណភាព៖ បញ្ជាក់ពីសមិទ្ធផលលេចធ្លោ និងផ្នែកជាក់លាក់សម្រាប់ការលូតលាស់។",
                "help_text": "Provide constructive narrative observations.",
                "question_type": QuestionType.TEXT,
                "weight": Decimal("0.0"),
                "is_required": False,
                "is_scored": False,
                "visible_to": "ALL"
            }
        )

        # 8. Evaluation Assignments
        # Assignment 1: admin -> evaluatee (bopha.chan)
        asg1, _ = EvaluationAssignment.objects.get_or_create(
            cycle=cycle,
            evaluator=admin_user,
            evaluatee=evaluatee,
            defaults={
                "form": form,
                "relationship_type": RelationshipType.MANAGER,
                "due_date": today + timedelta(days=14),
                "status": AssignmentStatus.IN_PROGRESS,
            }
        )
        eval1, _ = Evaluation.objects.get_or_create(
            assignment=asg1,
            defaults={
                "status": EvaluationStatus.DRAFT,
                "started_at": timezone.now(),
                "overall_comment": "Bopha has shown remarkable technical skills during this cycle.",
                "strengths": "Strong architectural design and reliable code delivery.",
                "improvements": "Continue speaking up more frequently in technical syncs."
            }
        )

        # Assignment 2: admin -> evaluator (dara.sok)
        asg2, _ = EvaluationAssignment.objects.get_or_create(
            cycle=cycle,
            evaluator=admin_user,
            evaluatee=evaluator,
            defaults={
                "form": form,
                "relationship_type": RelationshipType.MANAGER,
                "due_date": today + timedelta(days=14),
                "status": AssignmentStatus.PENDING,
            }
        )
        Evaluation.objects.get_or_create(
            assignment=asg2,
            defaults={"status": EvaluationStatus.DRAFT}
        )

        # 9. Calibration Session
        cal_session, _ = CalibrationSession.objects.get_or_create(
            cycle=cycle,
            name="2026 Q1 Engineering Calibration Session",
            defaults={
                "org_unit": eng_dept,
                "facilitator": admin_user,
                "scheduled_at": timezone.now(),
                "status": "IN_PROGRESS"
            }
        )

        # 10. Evaluation Results
        result1, _ = EvaluationResult.objects.get_or_create(
            cycle=cycle,
            evaluatee=evaluatee,
            defaults={
                "self_score": Decimal("4.20"),
                "manager_score": Decimal("4.50"),
                "peer_score": Decimal("4.30"),
                "subordinate_score": Decimal("4.40"),
                "student_score": None,
                "calculated_score": Decimal("4.35"),
                "calibrated_score": Decimal("4.40"),
                "final_score": Decimal("4.40"),
                "final_grade": "B",
                "rank_in_unit": 2,
                "response_count": 4,
                "status": ResultStatus.PUBLISHED,
                "summary_comment": "Strong contributor with outstanding system engineering competence.",
                "published_at": timezone.now() - timedelta(days=2),
            }
        )

        # Competency Results for result1 (for radar chart!)
        comp_scores_data = [
            (competencies["COMM"], Decimal("4.20")),
            (competencies["TEAM"], Decimal("4.60")),
            (competencies["LEAD"], Decimal("3.80")),
            (competencies["TECH"], Decimal("4.80")),
            (competencies["PROB"], Decimal("4.50")),
        ]
        for c, avg in comp_scores_data:
            CompetencyResult.objects.get_or_create(
                result=result1,
                competency=c,
                relationship_type="OVERALL",
                defaults={"avg_score": avg, "response_count": 4}
            )

        # Result 2 for evaluator (dara.sok)
        result2, _ = EvaluationResult.objects.get_or_create(
            cycle=cycle,
            evaluatee=evaluator,
            defaults={
                "self_score": Decimal("3.80"),
                "manager_score": Decimal("4.00"),
                "peer_score": Decimal("3.90"),
                "subordinate_score": Decimal("4.10"),
                "student_score": None,
                "calculated_score": Decimal("3.95"),
                "calibrated_score": Decimal("4.00"),
                "final_score": Decimal("4.00"),
                "final_grade": "B",
                "rank_in_unit": 3,
                "response_count": 4,
                "status": ResultStatus.PUBLISHED,
                "summary_comment": "Consistent performer with strong team collaboration.",
                "published_at": timezone.now() - timedelta(days=2),
            }
        )
        for c, avg in [
            (competencies["COMM"], Decimal("3.90")),
            (competencies["TEAM"], Decimal("4.20")),
            (competencies["LEAD"], Decimal("3.70")),
            (competencies["TECH"], Decimal("4.10")),
            (competencies["PROB"], Decimal("4.00")),
        ]:
            CompetencyResult.objects.get_or_create(
                result=result2,
                competency=c,
                relationship_type="OVERALL",
                defaults={"avg_score": avg, "response_count": 4}
            )

        # Result 3 for admin (self test result)
        result3, _ = EvaluationResult.objects.get_or_create(
            cycle=cycle,
            evaluatee=admin_user,
            defaults={
                "self_score": Decimal("4.80"),
                "manager_score": Decimal("4.90"),
                "peer_score": Decimal("4.75"),
                "subordinate_score": Decimal("4.85"),
                "student_score": None,
                "calculated_score": Decimal("4.82"),
                "calibrated_score": Decimal("4.85"),
                "final_score": Decimal("4.85"),
                "final_grade": "A",
                "rank_in_unit": 1,
                "response_count": 5,
                "status": ResultStatus.PUBLISHED,
                "summary_comment": "Exemplary leadership and technical execution throughout the cycle.",
                "published_at": timezone.now() - timedelta(days=1),
            }
        )
        for c, avg in [
            (competencies["COMM"], Decimal("4.90")),
            (competencies["TEAM"], Decimal("4.80")),
            (competencies["LEAD"], Decimal("5.00")),
            (competencies["TECH"], Decimal("4.90")),
            (competencies["PROB"], Decimal("4.70")),
        ]:
            CompetencyResult.objects.get_or_create(
                result=result3,
                competency=c,
                relationship_type="OVERALL",
                defaults={"avg_score": avg, "response_count": 5}
            )

        self.stdout.write(self.style.SUCCESS("Demo data seeded successfully!"))
