from rest_framework import serializers
from .models import (
    RatingScale,
    RatingScaleLevel,
    RatingBand,
    Competency,
    EvaluationForm,
    FormSection,
    FormQuestion,
    QuestionOption,
    FormStatus,
    QuestionType
)

class RatingScaleLevelSerializer(serializers.ModelSerializer):
    class Meta:
        model = RatingScaleLevel
        fields = ['id', 'scale_id', 'level_value', 'label', 'label_km', 'description', 'sort_order']

class RatingScaleSerializer(serializers.ModelSerializer):
    levels = RatingScaleLevelSerializer(many=True, read_only=True)

    class Meta:
        model = RatingScale
        fields = ['id', 'code', 'name', 'min_value', 'max_value', 'step', 'levels']

class CompetencySerializer(serializers.ModelSerializer):
    class Meta:
        model = Competency
        fields = ['id', 'code', 'name', 'name_km', 'category', 'description', 'is_active']

class QuestionOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuestionOption
        fields = ['id', 'question_id', 'label', 'label_km', 'score_value', 'sort_order']

class FormQuestionSerializer(serializers.ModelSerializer):
    options = QuestionOptionSerializer(many=True, read_only=True)
    scale = RatingScaleSerializer(read_only=True)
    competency_name = serializers.CharField(source='competency.name', read_only=True)
    competency_name_km = serializers.CharField(source='competency.name_km', read_only=True)

    class Meta:
        model = FormQuestion
        fields = [
            'id',
            'section_id',
            'competency_id',
            'competency_name',
            'competency_name_km',
            'question_text',
            'question_text_km',
            'help_text',
            'question_type',
            'scale_id',
            'scale',
            'options',
            'weight',
            'is_required',
            'is_scored',
            'requires_comment_below',
            'visible_to',
            'sort_order',
        ]

class FormSectionSerializer(serializers.ModelSerializer):
    questions = serializers.SerializerMethodField()

    class Meta:
        model = FormSection
        fields = ['id', 'form_id', 'title', 'title_km', 'description', 'weight', 'sort_order', 'questions']

    def get_questions(self, obj):
        qs = sorted(obj.questions.all(), key=lambda q: q.sort_order)
        return FormQuestionSerializer(qs, many=True).data

class EvaluationFormListSerializer(serializers.ModelSerializer):
    type_name = serializers.CharField(source='evaluation_type.name', read_only=True)
    created_by_name = serializers.SerializerMethodField()
    sections_count = serializers.SerializerMethodField()
    questions_count = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()

    class Meta:
        model = EvaluationForm
        fields = [
            'id',
            'code',
            'version',
            'name',
            'description',
            'evaluation_type_id',
            'type_name',
            'total_weight',
            'status',
            'created_by_id',
            'created_by_name',
            'is_mine',
            'sections_count',
            'questions_count',
            'published_at',
            'created_at',
            'updated_at',
        ]

    def get_is_mine(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.created_by_id == request.user.id
        return False

    def get_created_by_name(self, obj):
        if obj.created_by:
            return obj.created_by.get_full_name() or obj.created_by.username
        return "System"

    def get_sections_count(self, obj):
        return getattr(obj, '_sections_count', 0)

    def get_questions_count(self, obj):
        return getattr(obj, '_questions_count', 0)

class EvaluationFormDetailSerializer(serializers.ModelSerializer):
    type_name = serializers.CharField(source='evaluation_type.name', read_only=True)
    sections = FormSectionSerializer(many=True, read_only=True)
    default_scale = RatingScaleSerializer(read_only=True)

    class Meta:
        model = EvaluationForm
        fields = [
            'id',
            'code',
            'version',
            'name',
            'description',
            'evaluation_type_id',
            'type_name',
            'default_scale',
            'total_weight',
            'status',
            'created_by_id',
            'published_at',
            'created_at',
            'updated_at',
            'sections',
        ]

class CreateEvaluationFormSerializer(serializers.ModelSerializer):
    evaluation_type_id = serializers.IntegerField(write_only=True, required=False)
    default_scale_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    class Meta:
        model = EvaluationForm
        fields = [
            'id',
            'code',
            'version',
            'name',
            'description',
            'evaluation_type',
            'evaluation_type_id',
            'default_scale',
            'default_scale_id',
            'total_weight',
            'status'
        ]
        extra_kwargs = {
            'evaluation_type': {'required': False},
            'default_scale': {'required': False, 'allow_null': True},
        }

    def validate(self, attrs):
        if 'evaluation_type_id' in attrs:
            from apps.cycles.models import EvaluationType
            try:
                attrs['evaluation_type'] = EvaluationType.objects.get(pk=attrs.pop('evaluation_type_id'))
            except EvaluationType.DoesNotExist:
                raise serializers.ValidationError({'evaluation_type_id': 'Evaluation type not found.'})
        elif 'evaluation_type' not in attrs:
            from apps.cycles.models import EvaluationType
            first_type = EvaluationType.objects.first()
            if first_type:
                attrs['evaluation_type'] = first_type

        if 'default_scale_id' in attrs:
            scale_id = attrs.pop('default_scale_id')
            if scale_id:
                try:
                    attrs['default_scale'] = RatingScale.objects.get(pk=scale_id)
                except RatingScale.DoesNotExist:
                    raise serializers.ValidationError({'default_scale_id': 'Rating scale not found.'})
            else:
                attrs['default_scale'] = None

        return attrs

    def create(self, validated_data):
        from django.db import transaction
        sections_data = self.initial_data.get('sections', [])
        with transaction.atomic():
            form = EvaluationForm.objects.create(**validated_data)
            for s_idx, sec_data in enumerate(sections_data):
                section = FormSection.objects.create(
                    form=form,
                    title=sec_data.get('title', f"Section {s_idx + 1}"),
                    title_km=sec_data.get('title_km') or None,
                    description=sec_data.get('description') or None,
                    weight=sec_data.get('weight', 0.0),
                    sort_order=sec_data.get('sort_order', s_idx + 1)
                )
                questions_data = sec_data.get('questions', [])
                for q_idx, q_data in enumerate(questions_data):
                    comp_id = q_data.get('competency_id') or q_data.get('competency')
                    scale_id = q_data.get('scale_id') or q_data.get('scale')
                    q_type = q_data.get('question_type', 'RATING')
                    if q_type == 'BOOLEAN':
                        q_type = 'YES_NO'
                    q = FormQuestion.objects.create(
                        section=section,
                        competency_id=comp_id,
                        question_text=q_data.get('question_text', ''),
                        question_text_km=q_data.get('question_text_km') or None,
                        help_text=q_data.get('help_text') or None,
                        question_type=q_type,
                        scale_id=scale_id,
                        weight=q_data.get('weight', 1.0),
                        is_required=q_data.get('is_required', True),
                        is_scored=q_data.get('is_scored', True),
                        requires_comment_below=q_data.get('requires_comment_below'),
                        visible_to=q_data.get('visible_to', 'ALL'),
                        sort_order=q_data.get('sort_order', q_idx + 1)
                    )
                    options_data = q_data.get('options', [])
                    for o_idx, opt_data in enumerate(options_data):
                        QuestionOption.objects.create(
                            question=q,
                            label=opt_data.get('label', ''),
                            label_km=opt_data.get('label_km') or None,
                            score_value=opt_data.get('score_value', 0.0),
                            sort_order=opt_data.get('sort_order', o_idx + 1)
                        )
            return form

class CreateSectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = FormSection
        fields = ['id', 'title', 'title_km', 'description', 'weight', 'sort_order']

class CreateQuestionSerializer(serializers.ModelSerializer):
    question_type = serializers.CharField()
    competency_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    scale_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    class Meta:
        model = FormQuestion
        fields = [
            'id',
            'competency_id',
            'question_text',
            'question_text_km',
            'help_text',
            'question_type',
            'scale_id',
            'weight',
            'is_required',
            'is_scored',
            'requires_comment_below',
            'visible_to',
            'sort_order',
        ]

    def validate_question_type(self, value):
        if value == 'BOOLEAN':
            return 'YES_NO'
        if value not in QuestionType.values:
            raise serializers.ValidationError(f"Invalid question type: {value}. Allowed choices: {QuestionType.values}")
        return value

    def create(self, validated_data):
        options_data = self.initial_data.get('options', [])
        question = FormQuestion.objects.create(**validated_data)
        for o_idx, opt_data in enumerate(options_data):
            QuestionOption.objects.create(
                question=question,
                label=opt_data.get('label', ''),
                label_km=opt_data.get('label_km') or None,
                score_value=opt_data.get('score_value', 0.0),
                sort_order=opt_data.get('sort_order', o_idx + 1)
            )
        return question
