from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from apps.accounts.views import (
    CustomLoginView,
    CurrentUserProfileView,
    UserListView,
    UserAvatarView
)

urlpatterns = [
    path('auth/login/', CustomLoginView.as_view(), name='auth-login'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='auth-refresh'),
    path('users/me/', CurrentUserProfileView.as_view(), name='user-me'),
    path('users/', UserListView.as_view(), name='user-list'),
    path('users/<int:pk>/avatar/', UserAvatarView.as_view(), name='user-avatar'),
]
