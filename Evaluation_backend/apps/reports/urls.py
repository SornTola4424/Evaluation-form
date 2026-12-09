from django.urls import path
from .views import (
    ReportsSummaryView,
    ReportSnapshotCreateView,
    FormReportsListView,
    FormReportDetailView,
    UserDataReportView,
)

urlpatterns = [
    path('reports/summary/', ReportsSummaryView.as_view(), name='reports-summary'),
    path('reports/snapshot/', ReportSnapshotCreateView.as_view(), name='reports-snapshot'),
    path('reports/forms/', FormReportsListView.as_view(), name='reports-forms-list'),
    path('reports/forms/<int:pk>/', FormReportDetailView.as_view(), name='reports-form-detail'),
    path('reports/user-data/', UserDataReportView.as_view(), name='report-user-data-me'),
    path('reports/users/<int:pk>/', UserDataReportView.as_view(), name='report-user-data-detail'),
]
