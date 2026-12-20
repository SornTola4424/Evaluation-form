"""
Who may know what about peer and subordinate feedback.

Colleagues answer honestly only if the person they evaluate (and that person's
manager) cannot tell who wrote what. In review cycles therefore:
- only HR can see who filled in a peer or subordinate evaluation, or open it;
- a group's scores and comments stay hidden until enough people have answered.
"""
from django.db.models import Count

from apps.audit.models import SystemSetting
from apps.common.permissions import is_university_admin
from apps.cycles.models import is_survey_cycle
from apps.evaluations.models import EvaluationAssignment, EvaluationStatus

ANONYMOUS_GROUPS = ('PEER', 'SUBORDINATE')


def min_responses() -> int:
    value = SystemSetting.objects.filter(
        setting_key='evaluation.min_responses_for_anonymity'
    ).values_list('setting_value', flat=True).first()
    try:
        return int(value)
    except (TypeError, ValueError):
        return 3


def is_identity_hidden(user, assignment) -> bool:
    return (
        assignment.relationship_type in ANONYMOUS_GROUPS
        and assignment.evaluator_id != user.id
        and not is_survey_cycle(assignment.cycle)
        and not is_university_admin(user)
    )


def hidden_groups(user, cycle, evaluatee_id) -> set:
    """Groups with too few answers to show to this user without giving someone away."""
    if is_university_admin(user) or is_survey_cycle(cycle):
        return set()
    groups = ANONYMOUS_GROUPS + (('STUDENT',) if cycle.is_anonymous else ())
    counts = EvaluationAssignment.objects.filter(
        cycle=cycle, evaluatee_id=evaluatee_id, relationship_type__in=groups,
        evaluation__status__in=(EvaluationStatus.SUBMITTED, 'LOCKED'),
    ).values_list('relationship_type').annotate(n=Count('id'))
    needed = min_responses()
    return {group for group, n in counts if n < needed}
