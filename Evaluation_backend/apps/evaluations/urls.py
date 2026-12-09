from django.urls import path
from .views import (
    MyEvaluationsListView,
    TeamEvaluationsListView,
    EvaluationDetailView,
    EvaluationSaveAnswersView,
    EvaluationSubmitView,
    EvaluationRequestRevisionView,
)

urlpatterns = [
    path('evaluations/my/', MyEvaluationsListView.as_view(), name='my-evaluations'),
    path('evaluations/team/', TeamEvaluationsListView.as_view(), name='team-evaluations'),
    path('evaluations/<int:pk>/', EvaluationDetailView.as_view(), name='evaluation-detail'),
    path('evaluations/<int:pk>/answers/', EvaluationSaveAnswersView.as_view(), name='evaluation-save-answers'),
    path('evaluations/<int:pk>/submit/', EvaluationSubmitView.as_view(), name='evaluation-submit'),
    path('evaluations/<int:pk>/request-revision/', EvaluationRequestRevisionView.as_view(), name='evaluation-request-revision'),
]
