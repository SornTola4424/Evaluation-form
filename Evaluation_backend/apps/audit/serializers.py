from rest_framework import serializers
from .models import SystemSetting, AuditLog

class SystemSettingSerializer(serializers.ModelSerializer):
    updated_by_name = serializers.CharField(source='updated_by.get_full_name', read_only=True)

    class Meta:
        model = SystemSetting
        fields = ['id', 'setting_key', 'setting_value', 'value_type', 'description', 'updated_by_id', 'updated_by_name', 'updated_at']

class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source='actor.get_full_name', read_only=True)
    actor_username = serializers.CharField(source='actor.username', read_only=True)

    class Meta:
        model = AuditLog
        fields = ['id', 'actor_id', 'actor_name', 'actor_username', 'action', 'entity_type', 'entity_id', 'ip_address', 'user_agent', 'payload_json', 'created_at']
