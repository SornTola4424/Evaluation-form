from django.urls import path
from .views import (
    GoalListCreateView,
    GoalDetailUpdateView,
    DevelopmentPlanListCreateView,
    OneOnOneMeetingListCreateView,
)

urlpatterns = [
    path('goals/', GoalListCreateView.as_view(), name='goal-list-create'),
    path('goals/<int:pk>/', GoalDetailUpdateView.as_view(), name='goal-detail-update'),
    path('development-plans/', DevelopmentPlanListCreateView.as_view(), name='dev-plan-list-create'),
    path('meetings/', OneOnOneMeetingListCreateView.as_view(), name='meeting-list-create'),
]
