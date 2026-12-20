from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin


class GoalStatus(models.TextChoices):
    NOT_STARTED = 'NOT_STARTED', 'Not started'
    ON_TRACK = 'ON_TRACK', 'On track'
    AT_RISK = 'AT_RISK', 'At risk'
    BEHIND = 'BEHIND', 'Behind'
    COMPLETED = 'COMPLETED', 'Completed'
    CANCELLED = 'CANCELLED', 'Cancelled'


class Goal(models.Model, OracleEmptyStringCleanMixin):
    """What an employee agreed to achieve next; `cycle` is the review where it was agreed."""
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='user_id', related_name='goals')
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, null=True, db_column='cycle_id', related_name='goals')
    title = models.CharField(max_length=300)
    description = models.TextField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)
    progress_pct = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=GoalStatus.choices, default=GoalStatus.NOT_STARTED)
    approved_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, db_column='approved_by', related_name='approved_goals')
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'goals'


class GoalUpdate(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    goal = models.ForeignKey(Goal, on_delete=models.DO_NOTHING, db_column='goal_id', related_name='updates')
    updated_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='updated_by', related_name='goal_updates')
    progress_pct = models.DecimalField(max_digits=5, decimal_places=2)
    note = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'goal_updates'


class OneOnOneMeeting(models.Model, OracleEmptyStringCleanMixin):
    """The conversation between manager and employee about a published result."""
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, null=True, db_column='cycle_id', related_name='meetings')
    manager = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='manager_id', related_name='meetings_held')
    employee = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='employee_id', related_name='meetings_attended')
    meeting_at = models.DateTimeField()
    notes = models.TextField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'one_on_one_meetings'
