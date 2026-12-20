import logging
from django.db import transaction
from django.utils import timezone
from apps.cycles.models import is_survey_cycle, survey_cycle_code
from apps.evaluations.models import Evaluation, EvaluationAnswer, EvaluationStatus
from apps.forms.models import EvaluationForm
from apps.evaluations.services.oracle_procs import OracleEvaluationProcs
from apps.organization.models import UserOrgMembership
from apps.results.models import EvaluationResult, CompetencyResult, ResultStatus

logger = logging.getLogger(__name__)

# The only statuses in which an evaluatee may see their own result.
RELEASED_STATUSES = (ResultStatus.PUBLISHED, 'DISPUTED')


def needs_discussion(result) -> bool:
    """
    True while the employee's manager still has to talk through a published result.

    The employee can appeal at any time, but acknowledges only after that talk.
    People without a manager, and survey results, have no such step.
    """
    from apps.development.models import OneOnOneMeeting
    return (
        result.status in RELEASED_STATUSES
        and not is_survey_cycle(result.cycle)
        and UserOrgMembership.objects.filter(
            user=result.evaluatee, is_primary=True, end_date__isnull=True, manager__isnull=False
        ).exists()
        and not OneOnOneMeeting.objects.filter(cycle=result.cycle, employee=result.evaluatee).exists()
    )


def sync_survey_results(user):
    """
    Refresh the live results of the survey forms this user shares by public link.

    Each survey form collects responses in its own cycle (see survey_cycle_code),
    and its result card follows the responses as they arrive.

    Results of review cycles are never touched here: those are produced only by
    PKG_EVALUATION (calculate, calibrate, publish) when an administrator runs it.
    """
    try:
        with transaction.atomic():
            for form in EvaluationForm.objects.filter(created_by=user):
                _sync_survey_form(user, form)
    except Exception:
        logger.exception("Error syncing survey results for user %s", user.pk)


def _sync_survey_form(user, form):
    evaluations = list(
        Evaluation.objects.filter(
            assignment__form=form,
            assignment__evaluatee=user,
            assignment__cycle__code=survey_cycle_code(form.id),
            status=EvaluationStatus.SUBMITTED,
            overall_score__isnull=False,
        ).select_related('assignment').order_by('-submitted_at')
    )
    if not evaluations:
        return

    def average(*relationships):
        scores = [
            float(e.overall_score) for e in evaluations
            if not relationships or e.assignment.relationship_type in relationships
        ]
        return round(sum(scores) / len(scores), 2) if scores else None

    cycle_id = evaluations[0].assignment.cycle_id
    score = average()

    summary = []
    for label, field in (('', 'overall_comment'), ('Strengths: ', 'strengths'), ('Growth Areas: ', 'improvements')):
        texts = [getattr(e, field) for e in evaluations if getattr(e, field)][:3]
        if texts:
            summary.append(label + " • ".join(texts))

    result, _ = EvaluationResult.objects.get_or_create(
        cycle_id=cycle_id,
        evaluatee=user,
        defaults={'status': ResultStatus.PUBLISHED, 'published_at': timezone.now()},
    )
    result.calculated_score = score
    if result.calibrated_score is None:
        result.final_score = score
        result.final_grade = OracleEvaluationProcs.get_grade(cycle_id, score)
    result.peer_score = average('PEER')
    result.student_score = average('EXTERNAL', 'STUDENT')
    result.response_count = len(evaluations)
    if result.acknowledged_at is None:
        result.summary_comment = "\n\n".join(summary) or None
    result.save()

    ratings = {}
    for competency_id, rating in EvaluationAnswer.objects.filter(
        evaluation__in=evaluations,
        rating_value__isnull=False,
        is_not_applicable=False,
        question__competency__isnull=False,
    ).values_list('question__competency_id', 'rating_value'):
        ratings.setdefault(competency_id, []).append(float(rating))

    CompetencyResult.objects.filter(result=result).delete()
    for competency_id, values in ratings.items():
        CompetencyResult.objects.create(
            result=result,
            competency_id=competency_id,
            relationship_type='OVERALL',
            avg_score=round(sum(values) / len(values), 2),
            response_count=len(values),
        )
