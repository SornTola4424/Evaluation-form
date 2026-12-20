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
    OPEN = 'OPEN', 'Open'
    UNDER_REVIEW = 'UNDER_REVIEW', 'Under Review'
    UPHELD = 'UPHELD', 'Upheld'
    REJECTED = 'REJECTED', 'Rejected'
    WITHDRAWN = 'WITHDRAWN', 'Withdrawn'

class EvaluationResult(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id', related_name='results')
    evaluatee = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='evaluatee_id', related_name='evaluation_results')
    self_score = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    manager_score = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    peer_score = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    subordinate_score = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    student_score = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    calculated_score = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    calibrated_score = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    final_score = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    final_grade = models.CharField(max_length=10, null=True, blank=True)
    rank_in_unit = models.IntegerField(null=True, blank=True)
    response_count = models.IntegerField(default=0)
    status = models.CharField(max_length=20, choices=ResultStatus.choices, default=ResultStatus.DRAFT)
    summary_comment = models.TextField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    @property
    def acknowledge_comment(self):
        return self.summary_comment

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
    relationship_type = models.CharField(max_length=20, default='OVERALL')
    avg_score = models.DecimalField(max_digits=6, decimal_places=3)
    response_count = models.IntegerField(default=0)

    class Meta:
        managed = False
        db_table = 'competency_results'
        unique_together = (('result', 'competency', 'relationship_type'),)

class WorkflowStep(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id')
    step_order = models.IntegerField()
    step_name = models.CharField(max_length=100)
    approver_type = models.CharField(max_length=20, default='ROLE')
    approver_role = models.ForeignKey('accounts.Role', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='approver_role_id')
    approver_user = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='approver_user_id')

    class Meta:
        managed = False
        db_table = 'workflow_steps'

class ResultApproval(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    result = models.ForeignKey(EvaluationResult, on_delete=models.DO_NOTHING, db_column='result_id', related_name='approvals')
    step = models.ForeignKey(WorkflowStep, on_delete=models.DO_NOTHING, db_column='step_id')
    approver = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='approver_id')
    decision = models.CharField(max_length=20, default='PENDING')
    comment_text = models.CharField(max_length=1000, null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    @property
    def action(self):
        return self.decision

    class Meta:
        managed = False
        db_table = 'result_approvals'

class CalibrationSession(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id')
    org_unit = models.ForeignKey('organization.OrgUnit', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='org_unit_id')
    name = models.CharField(max_length=200)
    facilitator = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='facilitator_id')
    scheduled_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, default='PLANNED')

    class Meta:
        managed = False
        db_table = 'calibration_sessions'

    def __str__(self):
        return f"Calibration Session: {self.name}"

class CalibrationAdjustment(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    session = models.ForeignKey(CalibrationSession, on_delete=models.DO_NOTHING, db_column='session_id', related_name='adjustments')
    result = models.ForeignKey(EvaluationResult, on_delete=models.DO_NOTHING, db_column='result_id', related_name='adjustments')
    old_score = models.DecimalField(max_digits=7, decimal_places=3)
    new_score = models.DecimalField(max_digits=7, decimal_places=3)
    reason = models.CharField(max_length=1000)
    adjusted_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='adjusted_by')
    adjusted_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'calibration_adjustments'

class Appeal(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    result = models.ForeignKey(EvaluationResult, on_delete=models.DO_NOTHING, db_column='result_id', related_name='appeals')
    filed_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='filed_by', related_name='submitted_appeals')
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=AppealStatus.choices, default=AppealStatus.OPEN)
    resolution = models.TextField(null=True, blank=True)
    resolved_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='resolved_by', related_name='resolved_appeals')
    filed_at = models.DateTimeField(default=timezone.now)
    resolved_at = models.DateTimeField(null=True, blank=True)

    @property
    def appellant(self):
        return self.filed_by

    @property
    def reviewer(self):
        return self.resolved_by

    @property
    def resolution_notes(self):
        return self.resolution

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
