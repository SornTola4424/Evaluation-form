from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin

class ResultStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    CALCULATED = 'CALCULATED', 'Calculated'
    CALIBRATED = 'CALIBRATED', 'Calibrated'
    APPROVED = 'APPROVED', 'Approved'
    PUBLISHED = 'PUBLISHED', 'Published'
    ACKNOWLEDGED = 'ACKNOWLEDGED', 'Acknowledged'
    APPEALED = 'APPEALED', 'Appealed'

class CalibrationStatus(models.TextChoices):
    SCHEDULED = 'SCHEDULED', 'Scheduled'
    IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
    COMPLETED = 'COMPLETED', 'Completed'

class AppealStatus(models.TextChoices):
    SUBMITTED = 'SUBMITTED', 'Submitted'
    UNDER_REVIEW = 'UNDER_REVIEW', 'Under Review'
    UPHELD = 'UPHELD', 'Upheld'
    DISMISSED = 'DISMISSED', 'Dismissed'

class EvaluationResult(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id', related_name='results')
    evaluatee = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='evaluatee_id', related_name='evaluation_results')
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
    status = models.CharField(max_length=20, choices=ResultStatus.choices, default=ResultStatus.DRAFT)
    calculated_at = models.DateTimeField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    acknowledge_comment = models.TextField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'evaluation_results'
        unique_together = (('cycle', 'evaluatee'),)

    def __str__(self):
        return f"Result #{self.id} for {self.evaluatee} (Score: {self.final_score}, Grade: {self.final_grade})"

class CompetencyResult(models.Model):
    id = models.BigAutoField(primary_key=True)
    result = models.ForeignKey(EvaluationResult, on_delete=models.DO_NOTHING, db_column='result_id', related_name='competency_scores')
    competency = models.ForeignKey('forms.Competency', on_delete=models.DO_NOTHING, db_column='competency_id')
    avg_score = models.DecimalField(max_digits=5, decimal_places=2)

    class Meta:
        managed = False
        db_table = 'competency_results'
        unique_together = (('result', 'competency'),)

class WorkflowStep(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id')
    step_order = models.IntegerField()
    step_name = models.CharField(max_length=100)
    role_required = models.ForeignKey('accounts.Role', on_delete=models.DO_NOTHING, db_column='role_required_id')
    is_blocking = models.BooleanField(default=True)

    class Meta:
        managed = False
        db_table = 'workflow_steps'

class ResultApproval(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    result = models.ForeignKey(EvaluationResult, on_delete=models.DO_NOTHING, db_column='result_id', related_name='approvals')
    step = models.ForeignKey(WorkflowStep, on_delete=models.DO_NOTHING, db_column='step_id')
    approver = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='approver_id')
    action = models.CharField(max_length=20)
    comment_text = models.TextField(null=True, blank=True)
    action_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'result_approvals'

class CalibrationSession(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id')
    org_unit = models.ForeignKey('organization.OrgUnit', on_delete=models.DO_NOTHING, db_column='org_unit_id')
    session_date = models.DateField()
    status = models.CharField(max_length=20, choices=CalibrationStatus.choices, default=CalibrationStatus.SCHEDULED)
    facilitator = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='facilitator_id')
    notes = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'calibration_sessions'

class CalibrationAdjustment(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    session = models.ForeignKey(CalibrationSession, on_delete=models.DO_NOTHING, db_column='session_id', related_name='adjustments')
    result = models.ForeignKey(EvaluationResult, on_delete=models.DO_NOTHING, db_column='result_id', related_name='adjustments')
    old_score = models.DecimalField(max_digits=5, decimal_places=2)
    new_score = models.DecimalField(max_digits=5, decimal_places=2)
    reason = models.TextField()
    adjusted_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='adjusted_by')
    adjusted_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'calibration_adjustments'

class Appeal(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    result = models.ForeignKey(EvaluationResult, on_delete=models.DO_NOTHING, db_column='result_id', related_name='appeals')
    appellant = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='appellant_id', related_name='submitted_appeals')
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=AppealStatus.choices, default=AppealStatus.SUBMITTED)
    reviewer = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='reviewer_id', related_name='reviewed_appeals')
    resolution_notes = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'appeals'

class StatusHistory(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    entity_type = models.CharField(max_length=50)
    entity_id = models.BigIntegerField()
    old_status = models.CharField(max_length=50, null=True, blank=True)
    new_status = models.CharField(max_length=50)
    changed_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='changed_by')
    reason = models.CharField(max_length=500, null=True, blank=True)
    changed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'status_history'
