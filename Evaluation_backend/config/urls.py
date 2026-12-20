from django.contrib import admin
from django.urls import path, include
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
    SpectacularRedocView
)
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from django.db import connection
from apps.evaluations.services.oracle_procs import OracleEvaluationProcs

class HealthCheckView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        db_status = "UNKNOWN"
        oracle_version = None
        table_count = 0
        pkg_valid = False

        try:
            with connection.cursor() as cur:
                cur.execute("SELECT 1 FROM DUAL")
                db_status = "CONNECTED"
                raw_conn = getattr(connection, 'connection', None)
                if raw_conn and hasattr(raw_conn, 'version'):
                    oracle_version = raw_conn.version
                cur.execute("SELECT COUNT(*) FROM user_tables")
                table_count = cur.fetchone()[0]
                cur.execute("SELECT status FROM user_objects WHERE object_name = 'PKG_EVALUATION' AND object_type = 'PACKAGE BODY'")
                row = cur.fetchone()
                pkg_valid = (row and row[0] == 'VALID')

            return Response({
                "success": True,
                "status": "HEALTHY",
                "database": {
                    "engine": "Oracle Database",
                    "status": db_status,
                    "version": oracle_version,
                    "tables_count": table_count,
                },
                "pkg_evaluation_valid": pkg_valid,
            })
        except Exception as e:
            return Response({
                "success": False,
                "status": "UNHEALTHY",
                "error": str(e)
            }, status=503)

urlpatterns = [
    path('admin/', admin.site.urls),
    
    # OpenAPI Schema & Docs
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),

    # Health
    path('api/health/', HealthCheckView.as_view(), name='api-health'),

    # API v1 Endpoints
    path('api/v1/', include('apps.accounts.urls')),
    path('api/v1/', include('apps.evaluations.urls')),
    path('api/v1/', include('apps.results.urls')),
    path('api/v1/', include('apps.development.urls')),
    path('api/v1/', include('apps.organization.urls')),
    path('api/v1/', include('apps.cycles.urls')),
    path('api/v1/', include('apps.forms.urls')),
    path('api/v1/', include('apps.reports.urls')),
    path('api/v1/', include('apps.audit.urls')),
    path('api/v1/', include('apps.notifications.urls')),
]
