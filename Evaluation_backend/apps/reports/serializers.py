from rest_framework import serializers
from .models import (
    CycleProgressView,
    OverdueAssignmentView,
    ResultsDetailView,
    UnitCompetencyAvgView,
    GradeDistributionView,
    ReportSnapshot
)

class CycleProgressSerializer(serializers.ModelSerializer):
    class Meta:
        model = CycleProgressView
        fields = ['cycle_id', 'cycle_name', 'total_assignments', 'submitted', 'in_progress', 'pending', 'completion_pct']

class OverdueAssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = OverdueAssignmentView
        fields = ['id', 'cycle_id', 'evaluator_id', 'evaluator_name', 'email', 'evaluatee_id', 'relationship_type', 'due_date', 'days_overdue']

class UnitCompetencyAvgSerializer(serializers.ModelSerializer):
    org_unit_name = serializers.SerializerMethodField()
    competency_name = serializers.SerializerMethodField()

    class Meta:
        model = UnitCompetencyAvgView
        fields = ['cycle_id', 'org_unit_id', 'org_unit_name', 'competency_id', 'competency_name', 'avg_score', 'people']

    def get_org_unit_name(self, obj):
        from apps.organization.models import OrgUnit
        unit = OrgUnit.objects.filter(pk=obj.org_unit_id).first()
        return unit.name if unit else f"Unit {obj.org_unit_id}"

    def get_competency_name(self, obj):
        from apps.forms.models import Competency
        comp = Competency.objects.filter(pk=obj.competency_id).first()
        return comp.name if comp else f"Competency {obj.competency_id}"

class GradeDistributionSerializer(serializers.ModelSerializer):
    class Meta:
        model = GradeDistributionView
        fields = ['cycle_id', 'final_grade', 'people', 'pct']

class ReportSnapshotSerializer(serializers.ModelSerializer):
    generated_by_name = serializers.CharField(source='generated_by.get_full_name', read_only=True)
    cycle_name = serializers.CharField(source='cycle.name', read_only=True)

    class Meta:
        model = ReportSnapshot
        fields = ['id', 'cycle_id', 'cycle_name', 'report_type', 'snapshot_data', 'generated_by_id', 'generated_by_name', 'created_at']
