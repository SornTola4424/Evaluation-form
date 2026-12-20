from django.urls import path
from .views import GoalProgressView, ResultDiscussionView

urlpatterns = [
    path('results/<int:pk>/discussion/', ResultDiscussionView.as_view(), name='result-discussion'),
    path('goals/<int:pk>/', GoalProgressView.as_view(), name='goal-progress'),
]
