from rest_framework.permissions import BasePermission

class IsSuperAdmin(BasePermission):
    """Allows access only to superusers or users with SUPER_ADMIN role."""
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.user.is_superuser:
            return True
        return request.user.has_role('SUPER_ADMIN')

class IsHRAdmin(BasePermission):
    """Allows access to SUPER_ADMIN or HR_ADMIN."""
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.user.is_superuser:
            return True
        return request.user.has_any_role(['SUPER_ADMIN', 'HR_ADMIN'])

class IsManager(BasePermission):
    """Allows access to Managers, HR_ADMIN, or SUPER_ADMIN."""
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.user.is_superuser:
            return True
        return request.user.has_any_role(['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER'])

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
