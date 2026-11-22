from rest_framework import serializers
from .models import (
    AcademicPeriod,
    EvaluationType,
    EvaluationCycle,
    CycleScope,
    CycleForm,
    CycleStatus,
    RelationshipType
)

class AcademicPeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicPeriod
        fields = ['id', 'code', 'name', 'academic_year', 'semester', 'start_date', 'end_date', 'is_active']

class EvaluationTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = EvaluationType
        fields = ['id', 'code', 'name', 'description', 'is_anonymous_default']

class CycleScopeSerializer(serializers.ModelSerializer):
    org_unit_name = serializers.CharField(source='org_unit.name', read_only=True)
    position_title = serializers.CharField(source='position.title', read_only=True)

    class Meta:
        model = CycleScope
        fields = ['id', 'cycle_id', 'org_unit_id', 'org_unit_name', 'position_id', 'position_title', 'include_sub_units']

class CycleFormSerializer(serializers.ModelSerializer):
    form_name = serializers.CharField(source='form.name', read_only=True)
    target_role_name = serializers.CharField(source='target_role.name', read_only=True)

    class Meta:
        model = CycleForm
        fields = ['id', 'cycle_id', 'form_id', 'form_name', 'relationship_type', 'target_role_id', 'target_role_name']

class EvaluationCycleSerializer(serializers.ModelSerializer):
    type_name = serializers.CharField(source='evaluation_type.name', read_only=True)
    period_name = serializers.CharField(source='period.name', read_only=True)
    created_by_name = serializers.SerializerMethodField()
    scopes = CycleScopeSerializer(many=True, read_only=True)
    cycle_forms = CycleFormSerializer(many=True, read_only=True)
    assignments_count = serializers.SerializerMethodField()
    results_count = serializers.SerializerMethodField()

    class Meta:
        model = EvaluationCycle
        fields = [
            'id',
            'code',
            'name',
            'description',
            'evaluation_type_id',
            'type_name',
            'period_id',
            'period_name',
            'start_date',
            'end_date',
            'self_review_deadline',
            'evaluator_deadline',
            'calibration_deadline',
            'result_release_date',
            'status',
            'is_anonymous',
            'created_by_id',
            'created_by_name',
            'created_at',
            'updated_at',
            'scopes',
            'cycle_forms',
            'assignments_count',
            'results_count',
        ]

    def get_created_by_name(self, obj):
        if obj.created_by:
            return obj.created_by.get_full_name() or obj.created_by.username
        return "System"

    def get_assignments_count(self, obj):
        return getattr(obj, '_assignments_count', 0)

    def get_results_count(self, obj):
        return getattr(obj, '_results_count', 0)

class CreateEvaluationCycleSerializer(serializers.ModelSerializer):
    class Meta:
        model = EvaluationCycle
        fields = [
            'code',
            'name',
            'description',
            'evaluation_type',
            'period',
            'start_date',
            'end_date',
            'self_review_deadline',
            'evaluator_deadline',
            'calibration_deadline',
            'result_release_date',
            'status',
            'is_anonymous',
        ]
