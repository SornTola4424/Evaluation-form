from django.db import connection
from django.db.models import Avg, Count
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema

from .models import (
    CycleProgressView,
    OverdueAssignmentView,
    ResultsDetailView,
    UnitCompetencyAvgView,
    GradeDistributionView,
    ReportSnapshot
)
from .serializers import (
    CycleProgressSerializer,
    OverdueAssignmentSerializer,
    UnitCompetencyAvgSerializer,
    GradeDistributionSerializer,
    ReportSnapshotSerializer
)
from apps.cycles.models import SURVEY_CYCLE_PREFIX
from apps.evaluations.services.anonymity import hidden_groups, is_identity_hidden
from apps.cycles.models import EvaluationCycle
from apps.forms.models import EvaluationForm, FormSection, FormQuestion, QuestionOption
from apps.evaluations.models import Evaluation, EvaluationAssignment, EvaluationAnswer
from apps.accounts.models import ADMIN_ROLE_CODES, User

from apps.common.permissions import IsManager
from apps.results.services import RELEASED_STATUSES

def is_admin(user):
    from apps.common.permissions import is_university_admin
    return is_university_admin(user)

class ReportsSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: dict})
    def get(self, request):
        cycle_id = request.query_params.get('cycle_id')

        # 1. Cycle Progress from Oracle view v_cycle_progress
        progress_qs = CycleProgressView.objects.all()
        if cycle_id:
            progress_qs = progress_qs.filter(cycle_id=cycle_id)

        # 2. Grade Distribution from Oracle view v_grade_distribution
        grade_qs = GradeDistributionView.objects.all()
        if cycle_id:
            grade_qs = grade_qs.filter(cycle_id=cycle_id)

        # 3. Unit Competency Averages from Oracle view v_unit_competency_avg
        unit_qs = UnitCompetencyAvgView.objects.all()
        if cycle_id:
            unit_qs = unit_qs.filter(cycle_id=cycle_id)

        # 4. Overdue Assignments from Oracle view v_overdue_assignments
        overdue_qs = OverdueAssignmentView.objects.all()
        if cycle_id:
            overdue_qs = overdue_qs.filter(cycle_id=cycle_id)

        # 5. Cycles List
        cycles = EvaluationCycle.objects.exclude(
            code__startswith=SURVEY_CYCLE_PREFIX
        ).order_by('-start_date')
        cycles_data = [{"id": c.id, "name": c.name, "code": c.code, "status": c.status} for c in cycles]

        # 6. Overall Summary Metrics & Forms Scoping
        is_admin_user = is_admin(request.user)
        if not is_admin_user:
            # Who is late and how departments score is for HR only; others get their own forms.
            progress_qs = progress_qs.none()
            grade_qs = grade_qs.none()
            unit_qs = unit_qs.none()
            overdue_qs = overdue_qs.none()
            cycles_data = []
        scope = request.query_params.get('scope')
        author_id = request.query_params.get('author_id')

        if not is_admin_user or scope == 'mine':
            # Regular user OR Admin explicitly choosing to view their own authored forms
            forms = EvaluationForm.objects.filter(created_by=request.user).select_related('evaluation_type', 'created_by').order_by('-updated_at')
            total_evals = Evaluation.objects.filter(assignment__form__created_by=request.user, status='SUBMITTED')
        elif author_id and is_admin_user:
            # Admin filtering by a specific author
            forms = EvaluationForm.objects.filter(created_by_id=author_id).select_related('evaluation_type', 'created_by').order_by('-updated_at')
            total_evals = Evaluation.objects.filter(assignment__form__created_by_id=author_id, status='SUBMITTED')
        else:
            # Admin viewing all forms across all accounts (Organization Overview)
            forms = EvaluationForm.objects.select_related('evaluation_type', 'created_by').order_by('-updated_at')
            total_evals = Evaluation.objects.filter(status='SUBMITTED')

        guest_evals = total_evals.filter(assignment__evaluator__user_type='EXTERNAL').count()
        user_evals = total_evals.count() - guest_evals
        avg_score = total_evals.filter(overall_score__isnull=False).aggregate(avg=Avg('overall_score'))['avg']

        # Creators list for admin filtering
        creators_data = []
        if is_admin_user:
            creator_ids = EvaluationForm.objects.values_list('created_by_id', flat=True).distinct()
            users = User.objects.filter(id__in=creator_ids).order_by('first_name', 'username')
            creators_data = [
                {
                    "id": u.id,
                    "name": u.full_name or u.username,
                    "username": u.username,
                    "email": u.email
                }
                for u in users
            ]

        # 7. Forms Summary List
        forms_data = []
        for f in forms:
            f_evals = Evaluation.objects.filter(assignment__form_id=f.id, status='SUBMITTED')
            f_count = f_evals.count()
            f_guest = f_evals.filter(assignment__evaluator__user_type='EXTERNAL').count()
            f_user = f_count - f_guest
            f_avg = f_evals.filter(overall_score__isnull=False).aggregate(avg=Avg('overall_score'))['avg']
            forms_data.append({
                "id": f.id,
                "code": f.code,
                "name": f.name,
                "status": f.status,
                "type_name": f.evaluation_type.name if f.evaluation_type else "",
                "created_by_id": f.created_by_id,
                "created_by_name": (f.created_by.full_name or f.created_by.username) if f.created_by else None,
                "is_mine": f.created_by_id == request.user.id,
                "total_submissions": f_count,
                "guest_submissions": f_guest,
                "user_submissions": f_user,
                "average_score": round(float(f_avg), 2) if f_avg is not None else None,
            })

        return Response({
            "is_admin": is_admin_user,
            "creators": creators_data,
            "overall_stats": {
                "total_forms": forms.count(),
                "total_submissions": total_evals.count(),
                "guest_submissions": guest_evals,
                "user_submissions": user_evals,
                "average_score": round(float(avg_score), 2) if avg_score is not None else None,
            },
            "cycles": cycles_data,
            "forms": forms_data,
            "progress": CycleProgressSerializer(progress_qs, many=True).data,
            "grade_distribution": GradeDistributionSerializer(grade_qs, many=True).data,
            "unit_competency_averages": UnitCompetencyAvgSerializer(unit_qs, many=True).data,
            "overdue_assignments": OverdueAssignmentSerializer(overdue_qs[:50], many=True).data,
        })

class FormReportsListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        is_admin_user = is_admin(request.user)
        scope = request.query_params.get('scope')
        author_id = request.query_params.get('author_id')

        if not is_admin_user or scope == 'mine':
            forms = EvaluationForm.objects.filter(created_by=request.user).select_related('evaluation_type', 'created_by').order_by('-updated_at')
        elif author_id and is_admin_user:
            forms = EvaluationForm.objects.filter(created_by_id=author_id).select_related('evaluation_type', 'created_by').order_by('-updated_at')
        else:
            forms = EvaluationForm.objects.select_related('evaluation_type', 'created_by').order_by('-updated_at')

        result = []
        for f in forms:
            evals = Evaluation.objects.filter(assignment__form_id=f.id)
            total_submissions = evals.filter(status='SUBMITTED').count()
            guest_submissions = evals.filter(status='SUBMITTED', assignment__evaluator__user_type='EXTERNAL').count()
            user_submissions = total_submissions - guest_submissions
            avg_score = evals.filter(status='SUBMITTED', overall_score__isnull=False).aggregate(avg=Avg('overall_score'))['avg']
            latest = evals.filter(status='SUBMITTED').order_by('-submitted_at').values_list('submitted_at', flat=True).first()

            result.append({
                "id": f.id,
                "code": f.code,
                "name": f.name,
                "version": f.version,
                "status": f.status,
                "type_name": f.evaluation_type.name if f.evaluation_type else "",
                "created_by_id": f.created_by_id,
                "created_by_name": (f.created_by.full_name or f.created_by.username) if f.created_by else None,
                "is_mine": f.created_by_id == request.user.id,
                "total_submissions": total_submissions,
                "guest_submissions": guest_submissions,
                "user_submissions": user_submissions,
                "average_score": round(float(avg_score), 2) if avg_score is not None else None,
                "latest_submission": latest.isoformat() if latest else None,
            })
        return Response(result)

class FormReportDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        try:
            form = EvaluationForm.objects.select_related('evaluation_type', 'created_by').prefetch_related(
                'sections__questions__options',
                'sections__questions__scale__levels'
            ).get(pk=pk)
        except EvaluationForm.DoesNotExist:
            return Response({"error": "Evaluation form not found"}, status=status.HTTP_404_NOT_FOUND)

        if not (is_admin(request.user) or form.created_by_id == request.user.id):
            return Response({"error": "You do not have permission to view analytics for this form"}, status=status.HTTP_403_FORBIDDEN)

        evals_qs = Evaluation.objects.filter(assignment__form_id=form.id).select_related(
            'assignment__evaluator',
            'assignment__evaluatee'
        ).prefetch_related(
            'answers__question',
            'answers__option'
        ).order_by('-submitted_at', '-id')

        if not is_admin(request.user):
            # Form owners analyse their own surveys; review answers belong to HR
            evals_qs = evals_qs.filter(assignment__cycle__code__startswith=SURVEY_CYCLE_PREFIX)

        submitted_evals = [e for e in evals_qs if e.status == 'SUBMITTED']
        total_submissions = len(submitted_evals)
        guest_submissions = sum(1 for e in submitted_evals if e.assignment.evaluator.user_type == 'EXTERNAL')
        user_submissions = total_submissions - guest_submissions

        scores = [float(e.overall_score) for e in submitted_evals if e.overall_score is not None]
        avg_score = round(sum(scores) / len(scores), 2) if scores else None
        min_score = round(min(scores), 2) if scores else None
        max_score = round(max(scores), 2) if scores else None

        # Section and Question analytics
        sections_data = []
        for sec in form.sections.all().order_by('sort_order'):
            q_data = []
            for q in sec.questions.all().order_by('sort_order'):
                all_answers = EvaluationAnswer.objects.filter(
                    evaluation__assignment__form_id=form.id,
                    evaluation__status='SUBMITTED',
                    question_id=q.id
                ).select_related('evaluation__assignment__evaluator', 'option')

                q_ratings = [float(a.rating_value) for a in all_answers if a.rating_value is not None and not a.is_not_applicable]
                q_avg = round(sum(q_ratings) / len(q_ratings), 2) if q_ratings else None
                na_count = sum(1 for a in all_answers if a.is_not_applicable)

                # Rating distribution (1 to 5)
                rating_counts = {str(i): 0 for i in range(1, 6)}
                for r in q_ratings:
                    k = str(int(round(r)))
                    if k in rating_counts:
                        rating_counts[k] += 1

                # Choice options distribution
                choice_counts = []
                if q.options.exists():
                    opt_map = {opt.id: {"id": opt.id, "label": opt.label, "label_km": opt.label_km, "count": 0} for opt in q.options.all()}
                    for a in all_answers:
                        if a.option_id and a.option_id in opt_map:
                            opt_map[a.option_id]["count"] += 1
                    choice_counts = list(opt_map.values())

                # Yes/No distribution
                yes_no = {"yes": 0, "no": 0}
                if q.question_type == 'YES_NO':
                    for a in all_answers:
                        if a.bool_value is True:
                            yes_no["yes"] += 1
                        elif a.bool_value is False:
                            yes_no["no"] += 1

                # Sample comments
                comments = []
                for a in all_answers:
                    c_text = (a.comment_text or a.text_value or '').strip()
                    if c_text:
                        evaluator = a.evaluation.assignment.evaluator
                        eval_name = evaluator.get_full_name() or evaluator.username
                        comments.append({
                            "evaluator_name": eval_name,
                            "evaluator_type": evaluator.user_type,
                            "comment": c_text,
                            "date": a.answered_at.isoformat() if a.answered_at else None
                        })

                q_data.append({
                    "id": q.id,
                    "question_text": q.question_text,
                    "question_text_km": q.question_text_km,
                    "question_type": q.question_type,
                    "is_required": q.is_required,
                    "is_scored": q.is_scored,
                    "weight": float(q.weight),
                    "answers_count": all_answers.values('evaluation_id').distinct().count(),
                    "average_rating": q_avg,
                    "na_count": na_count,
                    "rating_counts": rating_counts,
                    "choice_counts": choice_counts,
                    "yes_no_counts": yes_no,
                    "comments": comments[:10],
                })

            sections_data.append({
                "id": sec.id,
                "title": sec.title,
                "title_km": sec.title_km,
                "weight": float(sec.weight),
                "questions": q_data
            })

        # Submissions log
        submissions_log = []
        for e in submitted_evals[:100]:
            evaluator = e.assignment.evaluator
            ans_items = []
            for a in e.answers.all():
                opt_label = a.option.label if a.option else None
                ans_items.append({
                    "question_id": a.question_id,
                    "question_text": a.question.question_text,
                    "rating_value": float(a.rating_value) if a.rating_value is not None else None,
                    "text_value": a.text_value,
                    "number_value": float(a.number_value) if a.number_value is not None else None,
                    "bool_value": a.bool_value,
                    "date_value": str(a.date_value) if a.date_value else None,
                    "option_label": opt_label,
                    "comment_text": a.comment_text,
                    "is_not_applicable": a.is_not_applicable
                })

            raw_email = evaluator.email or ""
            disp_email = raw_email
            if "+" in raw_email and "@" in raw_email:
                prefix, domain = raw_email.split("@", 1)
                clean_prefix = prefix.split("+")[0]
                disp_email = f"{clean_prefix}@{domain}"
            elif ".sub." in raw_email:
                disp_email = raw_email.split(".sub.")[0] + "@eval.local"

            submissions_log.append({
                "id": e.id,
                "status": e.status,
                "overall_score": float(e.overall_score) if e.overall_score is not None else None,
                "submitted_at": e.submitted_at.isoformat() if e.submitted_at else None,
                "evaluator_name": evaluator.get_full_name() or evaluator.username,
                "evaluator_email": disp_email,
                "evaluator_type": evaluator.user_type,
                "relationship_type": e.assignment.relationship_type,
                "overall_comment": e.overall_comment,
                "strengths": e.strengths,
                "improvements": e.improvements,
                "answers_count": len(ans_items),
                "answers": ans_items
            })

        return Response({
            "form": {
                "id": form.id,
                "code": form.code,
                "name": form.name,
                "description": form.description,
                "version": form.version,
                "total_weight": float(form.total_weight),
                "status": form.status,
                "type_name": form.evaluation_type.name if form.evaluation_type else "",
                "created_by_id": form.created_by_id,
                "created_by_name": (form.created_by.full_name or form.created_by.username) if form.created_by else "System",
                "is_mine": form.created_by_id == request.user.id,
            },
            "summary": {
                "total_submissions": total_submissions,
                "guest_submissions": guest_submissions,
                "user_submissions": user_submissions,
                "average_score": avg_score,
                "min_score": min_score,
                "max_score": max_score,
            },
            "sections": sections_data,
            "submissions": submissions_log
        })

class ReportSnapshotCreateView(APIView):
    permission_classes = [IsManager]

    def post(self, request):
        cycle_id = request.data.get('cycle_id')
        report_type = request.data.get('report_type', 'EXECUTIVE_SUMMARY')
        snapshot_payload = request.data.get('snapshot_data', {})

        snapshot = ReportSnapshot.objects.create(
            cycle_id=cycle_id,
            report_type=report_type,
            snapshot_data=snapshot_payload,
            generated_by=request.user
        )
        return Response(ReportSnapshotSerializer(snapshot).data, status=status.HTTP_201_CREATED)

class UserDataReportView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: dict})
    def get(self, request, pk=None):
        from django.shortcuts import get_object_or_404
        from apps.accounts.models import User, UserRole
        from apps.results.models import EvaluationResult
        from apps.evaluations.models import Evaluation
        from apps.forms.models import EvaluationForm

        if pk:
            target_user = get_object_or_404(User, pk=pk)
            is_admin_user = (
                request.user.is_superuser or
                request.user.is_staff or
                request.user.has_any_role(ADMIN_ROLE_CODES)
            )
            if request.user.id != target_user.id and not is_admin_user:
                return Response(
                    {"detail": "Permission denied to view this user's data report."},
                    status=status.HTTP_403_FORBIDDEN
                )
        else:
            target_user = request.user

        membership = target_user.memberships.select_related('org_unit', 'position', 'manager').filter(is_primary=True).first()
        if not membership:
            membership = target_user.memberships.select_related('org_unit', 'position', 'manager').first()

        manager_info = None
        if membership and membership.manager:
            manager_info = {
                "id": membership.manager.id,
                "name": membership.manager.get_full_name(),
                "email": membership.manager.email
            }

        roles = list(UserRole.objects.filter(user_id=target_user.id).select_related('role').values_list('role__name', flat=True))

        user_profile = {
            "id": target_user.id,
            "username": target_user.username,
            "email": target_user.email,
            "first_name": target_user.first_name,
            "last_name": target_user.last_name,
            "full_name": target_user.get_full_name(),
            "first_name_km": target_user.first_name_km,
            "last_name_km": target_user.last_name_km,
            "phone": target_user.phone,
            "gender": target_user.gender,
            "date_of_birth": target_user.date_of_birth.isoformat() if target_user.date_of_birth else None,
            "user_type": target_user.user_type,
            "status": target_user.status,
            "language": target_user.language,
            "timezone": target_user.timezone,
            "employee_code": target_user.employee_code,
            "department": target_user.department,
            "position": target_user.position_title,
            "teacher_id": target_user.teacher_id,
            "teacher_name": target_user.teacher.get_full_name() if target_user.teacher else None,
            "manager": manager_info,
            "roles": roles,
        }

        # 2. Evaluations Received / Final Results
        results_qs = EvaluationResult.objects.filter(evaluatee=target_user).select_related('cycle').prefetch_related('competency_scores__competency').order_by('-cycle__start_date')
        if target_user.id == request.user.id and not is_admin(request.user):
            # Nothing about a review cycle is shown to the employee before it is published
            results_qs = results_qs.filter(status__in=RELEASED_STATUSES)
        results_data = []
        all_competency_scores = {}
        hidden_by_cycle = {}
        for r in results_qs:
            c_scores = []
            hidden = hidden_groups(request.user, r.cycle, target_user.id)
            hidden_by_cycle[r.cycle_id] = hidden
            for cs in r.competency_scores.all():
                if cs.relationship_type in hidden:
                    continue
                c_name = cs.competency.name if cs.competency else "General"
                score_val = float(cs.avg_score) if cs.avg_score is not None else 0.0
                c_scores.append({
                    "competency": c_name,
                    "relationship_type": cs.relationship_type,
                    "avg_score": score_val,
                })
                if c_name not in all_competency_scores:
                    all_competency_scores[c_name] = []
                all_competency_scores[c_name].append(score_val)

            results_data.append({
                "id": r.id,
                "cycle_id": r.cycle.id if r.cycle else None,
                "cycle_name": r.cycle.name if r.cycle else "",
                "final_score": float(r.final_score) if r.final_score is not None else None,
                "final_grade": r.final_grade,
                "rank_in_unit": r.rank_in_unit,
                "response_count": r.response_count,
                "status": r.status,
                "summary_comment": r.summary_comment,
                "published_at": r.published_at.isoformat() if r.published_at else None,
                "acknowledged_at": r.acknowledged_at.isoformat() if r.acknowledged_at else None,
                "competency_scores": c_scores,
            })

        # Competency Radar Aggregation
        competency_radar = []
        for comp, scores in all_competency_scores.items():
            avg = round(sum(scores) / len(scores), 2) if scores else 0
            competency_radar.append({
                "competency": comp,
                "score": avg,
                "full_mark": 5.0 if avg <= 5.0 else 100.0,
            })

        # 3. Direct Feedback Received from Submitted Evaluations
        received_evals = Evaluation.objects.filter(
            assignment__evaluatee=target_user,
            status='SUBMITTED'
        ).select_related('assignment__cycle', 'assignment__form').order_by('-submitted_at')

        if target_user.id == request.user.id and not is_admin(request.user):
            received_evals = received_evals.filter(assignment__cycle_id__in=results_qs.values('cycle_id'))

        feedback_list = []
        for ev in received_evals[:20]:
            if ev.assignment.relationship_type in hidden_by_cycle.get(ev.assignment.cycle_id, ()):
                continue
            if ev.overall_comment or ev.strengths or ev.improvements:
                feedback_list.append({
                    "id": ev.id,
                    "cycle_name": ev.assignment.cycle.name if ev.assignment and ev.assignment.cycle else "General",
                    "form_name": ev.assignment.form.name if ev.assignment and ev.assignment.form else "Survey",
                    "relationship_type": ev.assignment.relationship_type if ev.assignment else "OTHER",
                    "score": float(ev.overall_score) if ev.overall_score is not None else None,
                    "strengths": ev.strengths,
                    "improvements": ev.improvements,
                    "comment": ev.overall_comment,
                    "submitted_at": ev.submitted_at.isoformat() if ev.submitted_at else None,
                })
                if is_identity_hidden(request.user, ev.assignment):
                    # An individual score or time could tell the reader who wrote it
                    feedback_list[-1].update(id=None, score=None, submitted_at=None)

        # 4. Completed Evaluations Given (Evaluator duty)
        given_evals = Evaluation.objects.filter(
            assignment__evaluator=target_user,
            status='SUBMITTED'
        ).select_related('assignment__evaluatee', 'assignment__cycle', 'assignment__form').order_by('-submitted_at')

        given_summary = []
        for g in given_evals[:20]:
            given_summary.append({
                "id": g.id,
                "evaluatee_name": g.assignment.evaluatee.get_full_name() if g.assignment and g.assignment.evaluatee else "Unknown",
                "cycle_name": g.assignment.cycle.name if g.assignment and g.assignment.cycle else "",
                "form_name": g.assignment.form.name if g.assignment and g.assignment.form else "",
                "score": float(g.overall_score) if g.overall_score is not None else None,
                "submitted_at": g.submitted_at.isoformat() if g.submitted_at else None,
            })

        # 5. Forms Created by This User
        user_forms = EvaluationForm.objects.filter(created_by=target_user).order_by('-created_at')
        forms_data = []
        for uf in user_forms:
            sub_qs = Evaluation.objects.filter(assignment__form_id=uf.id, status='SUBMITTED')
            sub_count = sub_qs.count()
            guest_count = sub_qs.filter(assignment__evaluator__user_type='EXTERNAL').count()
            avg_sc = sub_qs.filter(overall_score__isnull=False).aggregate(avg=Avg('overall_score'))['avg']
            forms_data.append({
                "id": uf.id,
                "code": uf.code,
                "name": uf.name,
                "status": uf.status,
                "created_at": uf.created_at.isoformat() if uf.created_at else None,
                "total_submissions": sub_count,
                "guest_submissions": guest_count,
                "average_score": round(float(avg_sc), 2) if avg_sc is not None else None,
            })

        # Summary Metrics
        avg_received = results_qs.filter(final_score__isnull=False).aggregate(avg=Avg('final_score'))['avg']
        if avg_received is None and received_evals.exists():
            avg_received = received_evals.filter(overall_score__isnull=False).aggregate(avg=Avg('overall_score'))['avg']

        return Response({
            "user": user_profile,
            "metrics": {
                "average_received_score": round(float(avg_received), 2) if avg_received is not None else None,
                "total_results": results_qs.count(),
                "total_evaluations_received": received_evals.count(),
                "total_evaluations_given": given_evals.count(),
                "total_forms_created": user_forms.count(),
            },
            "evaluation_results": results_data,
            "competency_radar": competency_radar,
            "feedback_received": feedback_list,
            "evaluations_given": given_summary,
            "created_forms": forms_data,
        })
