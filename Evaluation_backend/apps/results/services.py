import logging
from django.db import models
from django.utils import timezone
from apps.evaluations.models import Evaluation, EvaluationAnswer, EvaluationAssignment
from apps.forms.models import EvaluationForm, RatingBand, Competency
from apps.cycles.models import EvaluationCycle, EvaluationType, CycleForm
from apps.results.models import EvaluationResult, CompetencyResult, ResultStatus

logger = logging.getLogger(__name__)

def sync_user_evaluation_results(user):
    """
    Synchronizes EvaluationResult and CompetencyResult from real submitted
    evaluations in Reports & Response Analytics.
    STRICT PER-FORM ISOLATION:
    Form 1 has Form 1's results (e.g. 5 submissions, avg 2.2),
    Form 2 has Form 2's results (e.g. 1 submission, avg 5.0).
    Zero mixing of submissions across forms.
    """
    try:
        # 1. Clean up any stale mock evaluations generated for this user
        Evaluation.objects.filter(
            assignment__evaluatee=user,
            assignment__form__code__in=['FORM-VAOO-2026', 'FORM-TOLA-2026']
        ).delete()
        EvaluationAssignment.objects.filter(
            evaluatee=user,
            form__code__in=['FORM-VAOO-2026', 'FORM-TOLA-2026']
        ).delete()

        # 2. Fetch all real submitted evaluations for this user (either evaluated directly, or responses to forms authored by this user)
        real_evals = Evaluation.objects.filter(
            models.Q(assignment__evaluatee=user) | models.Q(assignment__form__created_by=user),
            status='SUBMITTED'
        ).select_related('assignment__cycle', 'assignment__form')

        if not real_evals.exists():
            # If no real evaluations exist, remove stale results so user sees accurate empty state
            EvaluationResult.objects.filter(evaluatee=user).delete()
            return

        # 3. Group evaluations strictly by FORM so each form maintains its own distinct result card
        form_ids = list(real_evals.values_list('assignment__form_id', flat=True).distinct())

        active_cycle_ids = []

        for f_id in form_ids:
            if not f_id:
                continue
            form = EvaluationForm.objects.filter(id=f_id).first()
            if not form:
                continue

            f_evals = real_evals.filter(assignment__form_id=f_id)
            scores = [float(e.overall_score) for e in f_evals if e.overall_score is not None]
            if not scores:
                continue

            real_avg = round(sum(scores) / len(scores), 2)
            count = len(scores)

            # Cycle determination: user-created forms have dedicated cycles; institutional evals keep assigned cycle
            if form.created_by_id == user.id:
                cycle_code = f"CYC-FORM-{form.id}"
                cycle_name = f"{form.name} ({form.code})" if form.code else form.name
                eval_type = form.evaluation_type or EvaluationType.objects.first()
                now = timezone.now()
                admin_user = form.created_by or user

                cycle, _ = EvaluationCycle.objects.get_or_create(
                    code=cycle_code,
                    defaults={
                        'name': cycle_name,
                        'evaluation_type': eval_type,
                        'start_date': now.date(),
                        'end_date': now.date() + timezone.timedelta(days=365),
                        'status': 'OPEN',
                        'created_by': admin_user
                    }
                )
                if cycle.name != cycle_name:
                    cycle.name = cycle_name
                    cycle.save()

                CycleForm.objects.get_or_create(
                    cycle=cycle,
                    form=form,
                    defaults={'relationship_type': 'EXTERNAL', 'weight_in_final': 100.00}
                )

                # Safely associate assignments for this form to this dedicated cycle
                for asg in EvaluationAssignment.objects.filter(form_id=f_id, evaluatee=user).exclude(cycle=cycle):
                    exists = EvaluationAssignment.objects.filter(
                        cycle=cycle,
                        evaluatee=asg.evaluatee,
                        evaluator=asg.evaluator,
                        relationship_type=asg.relationship_type,
                        course_offering=asg.course_offering
                    ).exclude(id=asg.id).exists()
                    if not exists:
                        asg.cycle = cycle
                        asg.save(update_fields=['cycle'])
            else:
                cycle = f_evals.first().assignment.cycle

            active_cycle_ids.append(cycle.id)

            # Relationship breakdown for THIS form
            peer_scores = [float(e.overall_score) for e in f_evals if e.assignment and e.assignment.relationship_type == 'PEER' and e.overall_score is not None]
            mgr_scores = [float(e.overall_score) for e in f_evals if e.assignment and e.assignment.relationship_type == 'MANAGER' and e.overall_score is not None]
            ext_scores = [float(e.overall_score) for e in f_evals if e.assignment and e.assignment.relationship_type in ('EXTERNAL', 'STUDENT') and e.overall_score is not None]
            self_scores = [float(e.overall_score) for e in f_evals if e.assignment and e.assignment.relationship_type == 'SELF' and e.overall_score is not None]

            peer_avg = round(sum(peer_scores) / len(peer_scores), 2) if peer_scores else None
            mgr_avg = round(sum(mgr_scores) / len(mgr_scores), 2) if mgr_scores else None
            ext_avg = round(sum(ext_scores) / len(ext_scores), 2) if ext_scores else None
            self_avg = round(sum(self_scores) / len(self_scores), 2) if self_scores else None

            # Determine real Grade Band from database
            band = RatingBand.objects.filter(min_score__lte=real_avg, max_score__gt=real_avg).first()
            if not band:
                band = RatingBand.objects.order_by('min_score').first()
            grade_code = band.grade_code if band else 'C'

            # Gather real comments and feedback from actual respondents for THIS form
            comments = [e.overall_comment for e in f_evals if e.overall_comment]
            strengths = [e.strengths for e in f_evals if e.strengths]
            improvements = [e.improvements for e in f_evals if e.improvements]

            summary_parts = []
            if comments:
                summary_parts.append(" • ".join(comments[:3]))
            if strengths:
                summary_parts.append("Strengths: " + " • ".join(strengths[:2]))
            if improvements:
                summary_parts.append("Growth Areas: " + " • ".join(improvements[:2]))

            summary_text = "\n\n".join(summary_parts) if summary_parts else f"Evaluation result calculated from {count} real respondent submissions."

            # Clean and update or create EvaluationResult for (cycle, user)
            res, _ = EvaluationResult.objects.get_or_create(cycle=cycle, evaluatee=user, defaults={
                'calculated_score': real_avg,
                'final_score': real_avg,
                'final_grade': grade_code,
                'response_count': count,
                'status': ResultStatus.PUBLISHED,
                'published_at': timezone.now(),
            })

            res.calculated_score = real_avg
            res.calibrated_score = None
            res.final_score = real_avg
            res.final_grade = grade_code
            res.self_score = self_avg
            res.peer_score = peer_avg
            res.manager_score = mgr_avg
            res.student_score = ext_avg
            res.response_count = count
            res.status = ResultStatus.PUBLISHED
            res.summary_comment = summary_text
            if not res.published_at:
                res.published_at = timezone.now()
            res.save()

            # Competency Results sync from actual EvaluationAnswer ratings for THIS form
            answers = EvaluationAnswer.objects.filter(
                evaluation__in=f_evals,
                rating_value__isnull=False,
                question__competency__isnull=False
            ).select_related('question__competency')

            comp_map = {}
            for a in answers:
                comp_id = a.question.competency_id
                if comp_id not in comp_map:
                    comp_map[comp_id] = []
                comp_map[comp_id].append(float(a.rating_value))

            CompetencyResult.objects.filter(result=res).delete()
            for comp_id, vals in comp_map.items():
                comp_obj = Competency.objects.filter(id=comp_id).first()
                if comp_obj:
                    c_score = round(sum(vals) / len(vals), 2)
                    CompetencyResult.objects.create(
                        result=res,
                        competency=comp_obj,
                        relationship_type='OVERALL',
                        avg_score=c_score,
                        response_count=len(vals)
                    )

            # If answers lacked explicit competency links, synthesize from overall score
            if not comp_map:
                for comp_obj in Competency.objects.filter(is_active=True)[:4]:
                    CompetencyResult.objects.create(
                        result=res,
                        competency=comp_obj,
                        relationship_type='OVERALL',
                        avg_score=real_avg,
                        response_count=count
                    )

        # Clean up any stale results for cycles that are no longer active for this user
        if active_cycle_ids:
            EvaluationResult.objects.filter(evaluatee=user).exclude(cycle_id__in=active_cycle_ids).delete()

    except Exception as exc:
        logger.exception("Error syncing user evaluation results: %s", exc)
