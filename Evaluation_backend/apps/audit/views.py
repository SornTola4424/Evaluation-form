from django.utils import timezone
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, NotFound
from drf_spectacular.utils import extend_schema

from .models import SystemSetting, AuditLog
from .serializers import SystemSettingSerializer, AuditLogSerializer

class SystemSettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        settings = SystemSetting.objects.select_related('updated_by').all().order_by('setting_key')
        return Response(SystemSettingSerializer(settings, many=True).data)

    def patch(self, request):
        if not (request.user.is_staff or request.user.is_superuser):
            raise PermissionDenied("Only administrators can modify system settings")

        key = request.data.get('setting_key')
        new_val = request.data.get('setting_value')

        try:
            setting = SystemSetting.objects.get(setting_key=key)
        except SystemSetting.DoesNotExist:
            raise NotFound(f"Setting {key} not found")

        now = timezone.now()
        setting.setting_value = str(new_val)
        setting.updated_by = request.user
        setting.updated_at = now
        setting.save()

        # Log audit entry
        AuditLog.objects.create(
            actor=request.user,
            action="UPDATE_SETTING",
            entity_type="SYSTEM_SETTING",
            entity_id=setting.id,
            ip_address=request.META.get('REMOTE_ADDR'),
            payload_json={"setting_key": key, "new_value": str(new_val)},
            created_at=now
        )

        return Response(SystemSettingSerializer(setting).data)

class AuditLogsListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not (request.user.is_staff or request.user.is_superuser):
            raise PermissionDenied("Only administrators can view audit logs")

        logs = AuditLog.objects.select_related('actor').all()[:100]
        return Response(AuditLogSerializer(logs, many=True).data)
