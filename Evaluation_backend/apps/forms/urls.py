from django.urls import path
from .views import (
    EvaluationFormListCreateView,
    EvaluationFormDetailView,
    FormAddSectionView,
    CompetencyListView,
    RatingScaleListView
)

urlpatterns = [
    path('forms/', EvaluationFormListCreateView.as_view(), name='form-list-create'),
    path('forms/<int:pk>/', EvaluationFormDetailView.as_view(), name='form-detail'),
    path('forms/<int:pk>/sections/', FormAddSectionView.as_view(), name='form-add-section'),
    path('competencies/', CompetencyListView.as_view(), name='competency-list'),
    path('rating-scales/', RatingScaleListView.as_view(), name='rating-scale-list'),
]
