from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin

class AuditLog(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    actor = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='user_id')
    action = models.CharField(max_length=100)
    entity_type = models.CharField(max_length=50)
    entity_id = models.BigIntegerField(null=True, blank=True)
    ip_address = models.CharField(max_length=45, null=True, blank=True)
    user_agent = models.CharField(max_length=500, null=True, blank=True)
    payload_json = models.JSONField(null=True, blank=True, db_column='new_values')
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'audit_logs'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.action} on {self.entity_type}#{self.entity_id} by {self.actor}"

class Attachment(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    entity_type = models.CharField(max_length=50)
    entity_id = models.BigIntegerField()
    file_name = models.CharField(max_length=255)
    file_size = models.IntegerField()
    mime_type = models.CharField(max_length=100)
    file_data = models.BinaryField(editable=False)
    etag = models.CharField(max_length=64, null=True, blank=True)
    uploaded_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='uploaded_by')
    uploaded_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'attachments'

class SystemSetting(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    setting_key = models.CharField(max_length=100, unique=True)
    setting_value = models.TextField(null=True, blank=True)
    value_type = models.CharField(max_length=10, default='STRING')
    description = models.CharField(max_length=300, null=True, blank=True)
    updated_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='updated_by')
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'system_settings'

    def __str__(self):
        return f"{self.setting_key} = {self.setting_value}"

    @classmethod
    def get_setting(cls, key: str, default=None):
        try:
            item = cls.objects.get(setting_key=key)
            val = item.setting_value
            if val is None:
                return default
            if item.value_type == 'NUMBER':
                return float(val) if '.' in val else int(val)
            elif item.value_type == 'BOOLEAN':
                return val.lower() in ('true', '1', 'yes')
            return val
        except cls.DoesNotExist:
            return default
