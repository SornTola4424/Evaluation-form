from django.urls import path
from .views import (
    MyEvaluationsListView,
    EvaluationDetailView,
    EvaluationSaveAnswersView,
    EvaluationSubmitView,
)

urlpatterns = [
    path('evaluations/my/', MyEvaluationsListView.as_view(), name='my-evaluations'),
    path('evaluations/<int:pk>/', EvaluationDetailView.as_view(), name='evaluation-detail'),
    path('evaluations/<int:pk>/answers/', EvaluationSaveAnswersView.as_view(), name='evaluation-save-answers'),
    path('evaluations/<int:pk>/submit/', EvaluationSubmitView.as_view(), name='evaluation-submit'),
]
