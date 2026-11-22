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
            'sections_count',
            'questions_count',
            'published_at',
            'created_at',
            'updated_at',
        ]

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
    class Meta:
        model = EvaluationForm
        fields = ['code', 'version', 'name', 'description', 'evaluation_type', 'default_scale', 'total_weight', 'status']

class CreateSectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = FormSection
        fields = ['title', 'title_km', 'description', 'weight', 'sort_order']

class CreateQuestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = FormQuestion
        fields = [
            'competency',
            'question_text',
            'question_text_km',
            'help_text',
            'question_type',
            'scale',
            'weight',
            'is_required',
            'is_scored',
            'requires_comment_below',
            'visible_to',
            'sort_order',
        ]
