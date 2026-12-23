from django.utils import timezone
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, NotFound, ValidationError
from drf_spectacular.utils import extend_schema

from apps.common.permissions import is_system_admin
from .models import SystemSetting, AuditLog
from .services import log_action
from .serializers import SystemSettingSerializer, AuditLogSerializer

# The settings this application reads; others in the table would do nothing if changed
USED_SETTINGS = (
    'evaluation.min_responses_for_anonymity', 'security.lock_minutes', 'security.max_failed_logins',
)

class SystemSettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        settings = SystemSetting.objects.select_related('updated_by').filter(setting_key__in=USED_SETTINGS).order_by('setting_key')
        return Response(SystemSettingSerializer(settings, many=True).data)

    def patch(self, request):
        if not is_system_admin(request.user):
            raise PermissionDenied("Only administrators can modify system settings")

        key = request.data.get('setting_key')
        new_val = request.data.get('setting_value')

        try:
            setting = SystemSetting.objects.get(setting_key=key)
        except SystemSetting.DoesNotExist:
            raise NotFound(f"Setting {key} not found")

        if setting.value_type == 'NUMBER' and not (str(new_val).isdigit() and int(new_val) > 0):
            raise ValidationError("Enter a whole number greater than zero.")
        if setting.value_type == 'BOOLEAN' and str(new_val) not in ('true', 'false'):
            raise ValidationError("Choose true or false.")

        now = timezone.now()
        setting.setting_value = str(new_val)
        setting.updated_by = request.user
        setting.updated_at = now
        setting.save()

        # Log audit entry
        log_action(request, 'UPDATE_SETTING', 'SYSTEM_SETTING', setting.id, setting=key, new_value=str(new_val))

        return Response(SystemSettingSerializer(setting).data)

class AuditLogsListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not is_system_admin(request.user):
            raise PermissionDenied("Only administrators can view audit logs")

        logs = AuditLog.objects.select_related('actor').all()[:100]
        return Response(AuditLogSerializer(logs, many=True).data)
