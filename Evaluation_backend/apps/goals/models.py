from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin

class GoalStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    ACTIVE = 'ACTIVE', 'Active'
    IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
    ACHIEVED = 'ACHIEVED', 'Achieved'
    MISSED = 'MISSED', 'Missed'
    CANCELLED = 'CANCELLED', 'Cancelled'

class Goal(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='user_id', related_name='goals')
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='cycle_id', related_name='goals')
    title = models.CharField(max_length=200)
    description = models.TextField(null=True, blank=True)
    category = models.CharField(max_length=50)
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=0.0)
    target_date = models.DateField(null=True, blank=True)
    progress_pct = models.IntegerField(default=0)
    status = models.CharField(max_length=20, choices=GoalStatus.choices, default=GoalStatus.DRAFT)
    parent = models.ForeignKey('self', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='parent_id', related_name='children')
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'goals'

    def __str__(self):
        return f"{self.title} ({self.progress_pct}%)"

class GoalUpdate(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    goal = models.ForeignKey(Goal, on_delete=models.DO_NOTHING, db_column='goal_id', related_name='updates')
    progress_pct = models.IntegerField()
    comment_text = models.TextField()
    updated_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='updated_by')
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'goal_updates'

class DevelopmentPlan(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    result = models.ForeignKey('results.EvaluationResult', on_delete=models.DO_NOTHING, db_column='result_id', related_name='dev_plans')
    area_for_growth = models.TextField()
    action_plan = models.TextField()
    target_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, default='PLANNED')
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'development_plans'

class OneOnOneMeeting(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    manager = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='manager_id', related_name='meetings_as_manager')
    employee = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='employee_id', related_name='meetings_as_employee')
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='cycle_id')
    meeting_date = models.DateTimeField()
    notes = models.TextField(null=True, blank=True)
    action_items = models.TextField(null=True, blank=True)
    status = models.CharField(max_length=20, default='SCHEDULED')

    class Meta:
        managed = False
        db_table = 'one_on_one_meetings'
