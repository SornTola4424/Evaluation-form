from django.urls import path
from .views import SystemSettingsView, AuditLogsListView

urlpatterns = [
    path('admin/settings/', SystemSettingsView.as_view(), name='admin-settings'),
    path('admin/audit-logs/', AuditLogsListView.as_view(), name='admin-audit-logs'),
]
