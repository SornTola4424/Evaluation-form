from rest_framework import serializers
from .models import (
    EvaluationAssignment,
    Evaluation,
    EvaluationAnswer,
    AssignmentStatus,
    EvaluationStatus
)
from apps.forms.models import (
    EvaluationForm,
    FormSection,
    FormQuestion,
    QuestionOption,
    RatingScale,
    RatingScaleLevel,
    QuestionType
)
from apps.accounts.models import User
from .services.anonymity import is_identity_hidden

class EvaluationAssignmentListSerializer(serializers.ModelSerializer):
    cycle_name = serializers.CharField(source='cycle.name', read_only=True)
    cycle_code = serializers.CharField(source='cycle.code', read_only=True)
    cycle_status = serializers.CharField(source='cycle.status', read_only=True)
    form_name = serializers.CharField(source='form.name', read_only=True)
    evaluatee_name = serializers.SerializerMethodField()
    evaluatee_email = serializers.CharField(source='evaluatee.email', read_only=True)
    evaluatee_department = serializers.CharField(source='evaluatee.department', read_only=True)
    evaluator_name = serializers.SerializerMethodField()
    evaluator_user_type = serializers.CharField(source='evaluator.user_type', read_only=True)
    evaluation_id = serializers.SerializerMethodField()
    evaluation_status = serializers.SerializerMethodField()

    class Meta:
        model = EvaluationAssignment
        fields = [
            'id',
            'cycle_id',
            'cycle_name',
            'cycle_code',
            'cycle_status',
            'form_id',
            'form_name',
            'evaluatee_id',
            'evaluatee_name',
            'evaluatee_email',
            'evaluatee_department',
            'evaluator_id',
            'evaluator_name',
            'evaluator_user_type',
            'relationship_type',
            'due_date',
            'status',
            'evaluation_id',
            'evaluation_status',
            'created_at',
        ]

    def get_evaluatee_name(self, obj):
        return obj.evaluatee.get_full_name() or obj.evaluatee.username

    def get_evaluator_name(self, obj):
        return obj.evaluator.get_full_name() or obj.evaluator.username

    def to_representation(self, obj):
        data = super().to_representation(obj)
        request = self.context.get('request')
        if request and is_identity_hidden(request.user, obj):
            data.update(id=None, evaluator_id=None, evaluator_name='Anonymous', evaluator_user_type=None, evaluation_id=None)
        return data

    def get_evaluation_id(self, obj):
        eval_obj = getattr(obj, 'evaluation', None)
        return eval_obj.id if eval_obj else None

    def get_evaluation_status(self, obj):
        eval_obj = getattr(obj, 'evaluation', None)
        return eval_obj.status if eval_obj else 'NOT_STARTED'


class QuestionOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuestionOption
        fields = [
            'id',
            'label',
            'label_km',
            'score_value',
            'sort_order',
        ]


class RatingScaleLevelSerializer(serializers.ModelSerializer):
    class Meta:
        model = RatingScaleLevel
        fields = [
            'id',
            'level_value',
            'label',
            'label_km',
            'description',
            'sort_order',
        ]


class RatingScaleSerializer(serializers.ModelSerializer):
    levels = RatingScaleLevelSerializer(many=True, read_only=True)

    class Meta:
        model = RatingScale
        fields = [
            'id',
            'code',
            'name',
            'min_value',
            'max_value',
            'step',
            'levels',
        ]


class FormQuestionDetailSerializer(serializers.ModelSerializer):
    scale = RatingScaleSerializer(read_only=True)
    options = QuestionOptionSerializer(many=True, read_only=True)
    competency_name = serializers.CharField(source='competency.name', read_only=True)

    class Meta:
        model = FormQuestion
        fields = [
            'id',
            'section_id',
            'competency_id',
            'competency_name',
            'question_text',
            'question_text_km',
            'help_text',
            'question_type',
            'scale',
            'options',
            'weight',
            'is_required',
            'is_scored',
            'requires_comment_below',
            'visible_to',
            'sort_order',
        ]


class FormSectionDetailSerializer(serializers.ModelSerializer):
    questions = serializers.SerializerMethodField()

    class Meta:
        model = FormSection
        fields = [
            'id',
            'title',
            'title_km',
            'description',
            'weight',
            'sort_order',
            'questions',
        ]

    def get_questions(self, obj):
        rel = self.context.get('relationship_type', 'ALL')
        # Filter visible_to in memory without issuing a separate query per section
        visible_questions = sorted([
            q for q in obj.questions.all()
            if q.visible_to in ('ALL', rel)
        ], key=lambda q: q.sort_order)
        return FormQuestionDetailSerializer(visible_questions, many=True, context=self.context).data


class EvaluationAnswerSerializer(serializers.ModelSerializer):
    class Meta:
        model = EvaluationAnswer
        fields = [
            'id',
            'question_id',
            'rating_value',
            'option_id',
            'text_value',
            'number_value',
            'bool_value',
            'date_value',
            'comment_text',
            'is_not_applicable',
            'answered_at',
        ]


class EvaluationDetailSerializer(serializers.ModelSerializer):
    assignment = serializers.SerializerMethodField()
    form = serializers.SerializerMethodField()
    answers = EvaluationAnswerSerializer(many=True, read_only=True)
    revision_note = serializers.SerializerMethodField()

    class Meta:
        model = Evaluation
        fields = [
            'id',
            'assignment_id',
            'status',
            'overall_score',
            'overall_comment',
            'strengths',
            'improvements',
            'started_at',
            'submitted_at',
            'locked_at',
            'assignment',
            'form',
            'answers',
            'revision_note',
        ]

    def get_revision_note(self, obj):
        """Why the evaluation was sent back; only while it waits to be corrected."""
        if obj.status != 'RETURNED':
            return None
        comment = obj.comments.select_related('author').order_by('-id').first()
        if comment is None:
            return None
        return {'author': comment.author.get_full_name() or comment.author.username, 'text': comment.body}

    def get_assignment(self, obj):
        asg = obj.assignment
        return {
            'id': asg.id,
            'cycle_id': asg.cycle_id,
            'cycle_name': asg.cycle.name,
            'cycle_code': asg.cycle.code,
            'cycle_status': asg.cycle.status,
            'evaluatee_id': asg.evaluatee_id,
            'evaluatee_name': asg.evaluatee.get_full_name() or asg.evaluatee.username,
            'evaluatee_email': asg.evaluatee.email,
            'evaluatee_department': asg.evaluatee.department,
            'relationship_type': asg.relationship_type,
            'due_date': asg.due_date,
            'status': asg.status,
        }

    def get_form(self, obj):
        form = obj.assignment.form
        context = {'relationship_type': obj.assignment.relationship_type}
        sections = sorted(form.sections.all(), key=lambda s: s.sort_order)
        return {
            'id': form.id,
            'name': form.name,
            'description': form.description,
            'sections': FormSectionDetailSerializer(sections, many=True, context=context).data,
        }


class AnswerBatchItemSerializer(serializers.Serializer):
    question_id = serializers.IntegerField()
    rating_value = serializers.DecimalField(max_digits=6, decimal_places=2, required=False, allow_null=True)
    option_id = serializers.IntegerField(required=False, allow_null=True)
    # MULTI_CHOICE: every option ticked. Each one is stored as its own answer row.
    option_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False, allow_null=True, allow_empty=True
    )
    text_value = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    number_value = serializers.DecimalField(max_digits=15, decimal_places=4, required=False, allow_null=True)
    bool_value = serializers.BooleanField(required=False, allow_null=True, default=None)
    date_value = serializers.DateField(required=False, allow_null=True)
    comment_text = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    is_not_applicable = serializers.BooleanField(default=False)


class EvaluationSaveAnswersSerializer(serializers.Serializer):
    answers = AnswerBatchItemSerializer(many=True, required=False, default=list)
    overall_comment = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    strengths = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    improvements = serializers.CharField(required=False, allow_null=True, allow_blank=True)
