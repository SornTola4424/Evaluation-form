from rest_framework.exceptions import ValidationError
from apps.cycles.models import CycleStatus
from apps.forms.models import FormQuestion, QuestionOption

# Evaluations may be edited or submitted only while the cycle is in one of these.
EDITABLE_CYCLE_STATUSES = (CycleStatus.OPEN, 'IN_REVIEW', 'CALIBRATION')


def ensure_cycle_accepts_answers(cycle):
    if cycle.status not in EDITABLE_CYCLE_STATUSES:
        raise ValidationError(
            f"This evaluation cycle is {cycle.status.lower()} and no longer accepts answers."
        )


def validate_answers(form, answers):
    """Reject answers to other forms' questions, foreign options and off-scale ratings."""
    questions = {
        q.id: q for q in FormQuestion.objects.filter(section__form=form).select_related('scale')
    }
    option_owner = dict(
        QuestionOption.objects.filter(question__section__form=form).values_list('id', 'question_id')
    )

    for item in answers:
        question = questions.get(item.get('question_id'))
        if question is None:
            raise ValidationError(f"Question {item.get('question_id')} is not part of this form.")

        option_id = item.get('option_id')
        if option_id is not None and option_owner.get(option_id) != question.id:
            raise ValidationError(f"Invalid option for question {question.id}.")

        rating = item.get('rating_value')
        if rating is not None:
            scale = question.scale or form.default_scale
            low, high = (scale.min_value, scale.max_value) if scale else (1, 5)
            if not low <= rating <= high:
                raise ValidationError(
                    f"Rating for question {question.id} must be between {low} and {high}."
                )
