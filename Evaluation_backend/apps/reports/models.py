from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin

class ReportSnapshot(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id', related_name='snapshots')
    report_type = models.CharField(max_length=50)
    snapshot_data = models.JSONField(db_column='payload')
    generated_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='generated_by')
    created_at = models.DateTimeField(default=timezone.now, db_column='generated_at')

    class Meta:
        managed = False
        db_table = 'report_snapshots'

class CycleProgressView(models.Model):
    cycle_id = models.BigIntegerField(primary_key=True)
    cycle_name = models.CharField(max_length=200)
    total_assignments = models.IntegerField()
    submitted = models.IntegerField()
    in_progress = models.IntegerField()
    pending = models.IntegerField()
    completion_pct = models.DecimalField(max_digits=5, decimal_places=2)

    class Meta:
        managed = False
        db_table = 'v_cycle_progress'

class OverdueAssignmentView(models.Model):
    id = models.BigIntegerField(primary_key=True)
    cycle_id = models.BigIntegerField()
    evaluator_id = models.BigIntegerField()
    evaluator_name = models.CharField(max_length=300)
    email = models.CharField(max_length=255)
    evaluatee_id = models.BigIntegerField()
    relationship_type = models.CharField(max_length=20)
    due_date = models.DateField()
    days_overdue = models.IntegerField()

    class Meta:
        managed = False
        db_table = 'v_overdue_assignments'

class ResultsDetailView(models.Model):
    result_id = models.BigIntegerField(primary_key=True)
    cycle_id = models.BigIntegerField()
    evaluatee_id = models.BigIntegerField()
    evaluatee_name = models.CharField(max_length=300)
    org_unit = models.CharField(max_length=150, null=True, blank=True)
    position_title = models.CharField(max_length=150, null=True, blank=True)
    self_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    manager_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    peer_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    subordinate_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    student_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    calculated_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    calibrated_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    final_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    final_grade = models.CharField(max_length=10, null=True, blank=True)
    rank_in_unit = models.IntegerField(null=True, blank=True)
    status = models.CharField(max_length=20)

    class Meta:
        managed = False
        db_table = 'v_results_detail'

class UnitCompetencyAvgView(models.Model):
    # Oracle view composite: cycle_id, org_unit_id, competency_id
    cycle_id = models.BigIntegerField(primary_key=True)
    org_unit_id = models.BigIntegerField()
    competency_id = models.BigIntegerField()
    avg_score = models.DecimalField(max_digits=5, decimal_places=3)
    people = models.IntegerField()

    class Meta:
        managed = False
        db_table = 'v_unit_competency_avg'

class GradeDistributionView(models.Model):
    # Oracle view composite: cycle_id, final_grade
    cycle_id = models.BigIntegerField(primary_key=True)
    final_grade = models.CharField(max_length=10)
    people = models.IntegerField()
    pct = models.DecimalField(max_digits=5, decimal_places=2)

    class Meta:
        managed = False
        db_table = 'v_grade_distribution'
