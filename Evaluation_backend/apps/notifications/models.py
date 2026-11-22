from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin

class NotificationStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    SENT = 'SENT', 'Sent'
    READ = 'READ', 'Read'
    FAILED = 'FAILED', 'Failed'

class NotificationTemplate(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    channel = models.CharField(max_length=20, default='IN_APP')
    subject = models.CharField(max_length=200)
    body = models.TextField()
    language = models.CharField(max_length=5, default='en')

    class Meta:
        managed = False
        db_table = 'notification_templates'

    def __str__(self):
        return f"{self.code} ({self.channel})"

class Notification(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='user_id', related_name='notifications')
    template_code = models.CharField(max_length=50, null=True, blank=True)
    channel = models.CharField(max_length=20, default='IN_APP')
    title = models.CharField(max_length=200)
    message = models.TextField()
    link_url = models.CharField(max_length=500, null=True, blank=True)
    entity_type = models.CharField(max_length=50, null=True, blank=True)
    entity_id = models.BigIntegerField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=NotificationStatus.choices, default=NotificationStatus.PENDING)
    sent_at = models.DateTimeField(null=True, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'notifications'
        ordering = ['-created_at']

    def __str__(self):
        return f"Notification to {self.user.username}: {self.title}"

class ReminderRule(models.Model):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id')
    days_before_due = models.IntegerField()
    template_code = models.CharField(max_length=50)
    is_active = models.BooleanField(default=True)

    class Meta:
        managed = False
        db_table = 'reminder_rules'
