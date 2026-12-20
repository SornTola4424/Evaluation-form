from decimal import Decimal
from django.db import transaction
from rest_framework import serializers
from apps.forms.models import EvaluationForm, FormQuestion
from apps.organization.models import OrgUnit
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
        fields = ['id', 'code', 'name', 'period_type', 'start_date', 'end_date', 'is_current']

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

    class Meta:
        model = CycleForm
        fields = ['id', 'cycle_id', 'form_id', 'form_name', 'relationship_type', 'weight_in_final']

class EvaluationCycleSerializer(serializers.ModelSerializer):
    type_name = serializers.CharField(source='evaluation_type.name', read_only=True)
    period_name = serializers.CharField(source='period.name', read_only=True)
    created_by_name = serializers.SerializerMethodField()
    scopes = CycleScopeSerializer(many=True, read_only=True)
    cycle_forms = CycleFormSerializer(many=True, read_only=True)
    assignments_count = serializers.SerializerMethodField()
    results_count = serializers.SerializerMethodField()
    submitted_count = serializers.SerializerMethodField()
    approved_count = serializers.SerializerMethodField()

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
            'submitted_count',
            'results_count',
            'approved_count',
        ]

    def get_created_by_name(self, obj):
        if obj.created_by:
            return obj.created_by.get_full_name() or obj.created_by.username
        return "System"

    def get_assignments_count(self, obj):
        return getattr(obj, '_assignments_count', 0)

    def get_submitted_count(self, obj):
        return getattr(obj, '_submitted_count', 0)

    def get_approved_count(self, obj):
        return getattr(obj, '_approved_count', 0)

    def get_results_count(self, obj):
        return getattr(obj, '_results_count', 0)

class CycleFormInputSerializer(serializers.Serializer):
    """Which form one group of evaluators fills in, and how much it counts."""
    # The relationships PKG_EVALUATION.generate_assignments can create automatically
    relationship_type = serializers.ChoiceField(choices=['SELF', 'MANAGER', 'PEER', 'SUBORDINATE'])
    form_id = serializers.IntegerField()
    weight_in_final = serializers.DecimalField(
        max_digits=6, decimal_places=2, min_value=Decimal('0.01'), max_value=Decimal('100'), default=Decimal('100')
    )

class CreateEvaluationCycleSerializer(serializers.ModelSerializer):
    cycle_forms = CycleFormInputSerializer(many=True, required=False, write_only=True)
    # Departments taking part, sub-units included; an empty list means everyone
    org_unit_ids = serializers.PrimaryKeyRelatedField(
        many=True, required=False, write_only=True, queryset=OrgUnit.objects.filter(is_active=True)
    )
    evaluation_type_id = serializers.IntegerField(write_only=True, required=False)
    period_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    self_review_deadline = serializers.DateField(required=False, allow_null=True)
    evaluator_deadline = serializers.DateField(required=False, allow_null=True)
    calibration_deadline = serializers.DateField(required=False, allow_null=True)
    result_release_date = serializers.DateField(required=False, allow_null=True)

    class Meta:
        model = EvaluationCycle
        fields = [
            'id',
            'code',
            'name',
            'description',
            'evaluation_type',
            'evaluation_type_id',
            'period',
            'period_id',
            'start_date',
            'end_date',
            'self_review_deadline',
            'evaluator_deadline',
            'calibration_deadline',
            'result_release_date',
            'status',
            'is_anonymous',
            'cycle_forms',
            'org_unit_ids',
        ]
        extra_kwargs = {
            'evaluation_type': {'required': False},
            'period': {'required': False, 'allow_null': True},
            'description': {'required': False, 'allow_null': True},
            'status': {'required': False},
            'is_anonymous': {'required': False},
        }

    def to_internal_value(self, data):
        # Convert empty strings in date and nullable fields to None
        mutable_data = data.copy() if hasattr(data, 'copy') else dict(data)
        for field_name in [
            'self_review_deadline',
            'evaluator_deadline',
            'calibration_deadline',
            'result_release_date',
            'period',
            'period_id',
            'description'
        ]:
            if field_name in mutable_data and mutable_data[field_name] == "":
                mutable_data[field_name] = None
        return super().to_internal_value(mutable_data)

    def validate_cycle_forms(self, items):
        relationships = [item['relationship_type'] for item in items]
        if len(relationships) != len(set(relationships)):
            raise serializers.ValidationError("Each evaluator group can use only one form.")
        for item in items:
            form = EvaluationForm.objects.filter(pk=item['form_id']).first()
            if form is None:
                raise serializers.ValidationError(f"Form {item['form_id']} was not found.")
            if form.status != 'PUBLISHED':
                raise serializers.ValidationError(f'Publish the form "{form.name}" before using it in a cycle.')
            if not FormQuestion.objects.filter(section__form=form, question_type='RATING', is_scored=True).exists():
                raise serializers.ValidationError(f'The form "{form.name}" has no scored rating question.')
        return items

    def _save_forms(self, cycle, items):
        if items is None:
            return
        if cycle.assignments.exists():
            raise serializers.ValidationError({'cycle_forms': ['Forms cannot change after assignments are generated.']})
        CycleForm.objects.filter(cycle=cycle).delete()
        for item in items:
            CycleForm.objects.create(cycle=cycle, **item)

    def _save_scope(self, cycle, org_units):
        if org_units is None:
            return
        if cycle.assignments.exists():
            raise serializers.ValidationError(
                {'org_unit_ids': ['Departments cannot change after assignments are generated.']}
            )
        CycleScope.objects.filter(cycle=cycle).delete()
        for unit in org_units:
            CycleScope.objects.create(cycle=cycle, org_unit=unit, include_sub_units=True)

    @transaction.atomic
    def create(self, validated_data):
        items = validated_data.pop('cycle_forms', None)
        org_units = validated_data.pop('org_unit_ids', None)
        cycle = super().create(validated_data)
        self._save_forms(cycle, items)
        self._save_scope(cycle, org_units)
        return cycle

    @transaction.atomic
    def update(self, instance, validated_data):
        items = validated_data.pop('cycle_forms', None)
        org_units = validated_data.pop('org_unit_ids', None)
        cycle = super().update(instance, validated_data)
        self._save_forms(cycle, items)
        self._save_scope(cycle, org_units)
        return cycle

    def validate(self, attrs):
        if 'evaluation_type_id' in attrs:
            type_id = attrs.pop('evaluation_type_id')
            try:
                attrs['evaluation_type'] = EvaluationType.objects.get(pk=type_id)
            except EvaluationType.DoesNotExist:
                raise serializers.ValidationError({'evaluation_type_id': 'Evaluation type not found.'})
        elif 'evaluation_type' not in attrs and self.instance is None:
            first_type = EvaluationType.objects.first()
            if first_type:
                attrs['evaluation_type'] = first_type
            else:
                raise serializers.ValidationError({'evaluation_type': 'Evaluation type is required.'})

        if 'period_id' in attrs:
            p_id = attrs.pop('period_id')
            if p_id:
                try:
                    attrs['period'] = AcademicPeriod.objects.get(pk=p_id)
                except AcademicPeriod.DoesNotExist:
                    raise serializers.ValidationError({'period_id': 'Academic period not found.'})
            else:
                attrs['period'] = None

        if attrs.get('start_date') and attrs.get('end_date'):
            if attrs['end_date'] < attrs['start_date']:
                raise serializers.ValidationError({'end_date': 'End date must be greater than or equal to start date.'})

        return attrs
