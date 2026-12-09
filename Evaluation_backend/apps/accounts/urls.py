from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from apps.accounts.views import (
    CustomLoginView,
    UserRegisterView,
    ChangePasswordView,
    CurrentUserProfileView,
    UserListView,
    TeacherListView,
    UserAvatarView,
    AdminUserMetaView,
    AdminUserListCreateView,
    AdminUserDetailView,
    AdminUserUnlockView,
)

urlpatterns = [
    path('auth/login/', CustomLoginView.as_view(), name='auth-login'),
    path('auth/register/', UserRegisterView.as_view(), name='auth-register'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='auth-refresh'),
    path('auth/change-password/', ChangePasswordView.as_view(), name='auth-change-password'),
    path('users/me/', CurrentUserProfileView.as_view(), name='user-me'),
    path('users/', UserListView.as_view(), name='user-list'),
    path('teachers/', TeacherListView.as_view(), name='teacher-list'),
    path('users/<int:pk>/avatar/', UserAvatarView.as_view(), name='user-avatar'),
    path('admin/users/meta/', AdminUserMetaView.as_view(), name='admin-user-meta'),
    path('admin/users/', AdminUserListCreateView.as_view(), name='admin-user-list-create'),
    path('admin/users/<int:pk>/', AdminUserDetailView.as_view(), name='admin-user-detail'),
    path('admin/users/<int:pk>/unlock/', AdminUserUnlockView.as_view(), name='admin-user-unlock'),
]
