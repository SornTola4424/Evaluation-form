from django.urls import path
from .views import (
    MyResultsListView,
    GenerateMyResultView,
    TeamResultsListView,
    ResultDetailView,
    AcknowledgeResultView,
    AppealResultView,
    ApproveResultView,
    CalibrationResultsListView,
    ApplyCalibrationView,
)

urlpatterns = [
    path('results/my/', MyResultsListView.as_view(), name='my-results'),
    path('results/my/generate/', GenerateMyResultView.as_view(), name='my-results-generate'),
    path('results/team/', TeamResultsListView.as_view(), name='team-results'),
    path('results/<int:pk>/', ResultDetailView.as_view(), name='result-detail'),
    path('results/<int:pk>/acknowledge/', AcknowledgeResultView.as_view(), name='result-acknowledge'),
    path('results/<int:pk>/appeal/', AppealResultView.as_view(), name='result-appeal'),
    path('results/<int:pk>/approve/', ApproveResultView.as_view(), name='result-approve'),
    path('calibration/results/', CalibrationResultsListView.as_view(), name='calibration-results'),
    path('calibration/adjust/', ApplyCalibrationView.as_view(), name='calibration-adjust'),
]
