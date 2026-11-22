from django.urls import path
from .views import ReportsSummaryView, ReportSnapshotCreateView

urlpatterns = [
    path('reports/summary/', ReportsSummaryView.as_view(), name='reports-summary'),
    path('reports/snapshot/', ReportSnapshotCreateView.as_view(), name='reports-snapshot'),
]
