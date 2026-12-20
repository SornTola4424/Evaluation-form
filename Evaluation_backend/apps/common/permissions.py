from rest_framework.permissions import BasePermission

def is_university_admin(user) -> bool:
    if not (user and user.is_authenticated):
        return False
    if user.is_superuser or user.is_staff:
        return True
    return user.has_any_role(['SUPER_ADMIN', 'HR_ADMIN', 'ADMIN'])


def is_university_teacher(user) -> bool:
    if not (user and user.is_authenticated):
        return False
    return getattr(user, 'user_type', None) == 'TEACHER' or user.has_role('TEACHER')


def is_manager_of(user, evaluatee) -> bool:
    """True when the user is the evaluatee's direct manager, or their teacher."""
    if not (user and user.is_authenticated) or user.id == evaluatee.id:
        return False
    from apps.organization.models import UserOrgMembership
    if UserOrgMembership.objects.filter(manager=user, user=evaluatee).exists():
        return True
    return is_university_teacher(user) and evaluatee.teacher_id == user.id


class IsSuperAdmin(BasePermission):
    """Allows access only to superusers or users with SUPER_ADMIN / ADMIN role."""
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.user.is_superuser:
            return True
        return request.user.has_any_role(['SUPER_ADMIN', 'ADMIN'])

class IsHRAdmin(BasePermission):
    """Allows access to SUPER_ADMIN, HR_ADMIN, or ADMIN."""
    def has_permission(self, request, view):
        return is_university_admin(request.user)

class IsManager(BasePermission):
    """Allows access to Teachers, Managers, or Admins."""
    def has_permission(self, request, view):
        return is_university_admin(request.user) or is_university_teacher(request.user) or (
            request.user and request.user.is_authenticated and request.user.has_role('MANAGER')
        )

class HasRole(BasePermission):
    """Generic role checker permission class."""
    def __init__(self, *allowed_roles):
        self.allowed_roles = allowed_roles

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.user.is_superuser:
            return True
        return request.user.has_any_role(self.allowed_roles)

class HasPermissionCode(BasePermission):
    """Checks if user has a specific permission code assigned via their roles."""
    def __init__(self, perm_code: str):
        self.perm_code = perm_code

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.user.is_superuser:
            return True
        return request.user.has_perm_code(self.perm_code)
