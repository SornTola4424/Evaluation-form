import hashlib
from django.utils.decorators import method_decorator
from django_ratelimit.decorators import ratelimit
from rest_framework import status, generics
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from apps.audit.services import log_action
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from apps.accounts.models import ROLE_CODES, User, UserAvatar, DEFAULT_ROLE_CODES
from apps.accounts.serializers import (
    CustomTokenObtainPairSerializer,
    UserProfileSerializer,
    UserRegisterSerializer
)

def login_username_key(group, request):
    # All web logins reach Django from the Next.js server's address, so an IP key
    # would make every user share one limit. Count attempts per account instead.
    return str(request.data.get('username') or '').strip().lower() or 'missing-username'

@method_decorator(ratelimit(key=login_username_key, rate='5/m', method='POST', block=True), name='post')
class CustomLoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

class UserRegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = UserRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        from rest_framework_simplejwt.tokens import RefreshToken
        refresh = RefreshToken.for_user(user)

        return Response({
            "success": True,
            "message": "Account created successfully.",
            "user": UserProfileSerializer(user).data,
            "access": str(refresh.access_token),
            "refresh": str(refresh),
        }, status=status.HTTP_201_CREATED)

class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        old_password = request.data.get('old_password')
        new_password = request.data.get('new_password')
        if not old_password or not new_password:
            return Response({"detail": "Both old_password and new_password are required."}, status=status.HTTP_400_BAD_REQUEST)
        if len(new_password) < 6:
            return Response({"detail": "New password must be at least 6 characters long."}, status=status.HTTP_400_BAD_REQUEST)
        if not request.user.check_password(old_password):
            return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)

        request.user.set_password(new_password)
        request.user.save()
        return Response({"success": True, "message": "Password changed successfully."})

class CurrentUserProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserProfileSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user

class TeacherListView(APIView):
    """Returns active teachers so students can select their own teacher."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from django.db.models import Q
        teachers = User.objects.filter(
            is_active=True,
            deleted_at__isnull=True,
        ).filter(
            Q(user_type='TEACHER') | Q(user_roles__role__code='TEACHER')
        ).distinct().order_by('first_name', 'last_name', 'username')
        return Response([
            {
                "id": t.id,
                "username": t.username,
                "full_name": t.get_full_name() or t.username,
                "email": t.email,
            }
            for t in teachers
        ])

from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

class UserAvatarView(APIView):
    """
    Serves the binary BLOB user avatar with ETag and Cache-Control headers.
    Completely avoids Base64 encoding.
    """
    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request, pk):
        try:
            avatar = UserAvatar.objects.only('id', 'image_data', 'mime_type', 'updated_at').get(user_id=pk)
        except UserAvatar.DoesNotExist:
            # No photo is the normal case: the page then shows the person's initials
            return Response(status=status.HTTP_204_NO_CONTENT)

        raw_bytes = bytes(avatar.image_data)
        etag = f'"{hashlib.md5(raw_bytes).hexdigest()}"'

        # Check client cache ETag
        if request.headers.get('If-None-Match') == etag:
            return HttpResponse(status=status.HTTP_304_NOT_MODIFIED)

        response = HttpResponse(raw_bytes, content_type=avatar.mime_type)
        response['ETag'] = etag
        response['Cache-Control'] = 'private, max-age=3600'
        return response

    def post(self, request, pk):
        if not request.user.is_authenticated:
            return Response({"detail": "Authentication required"}, status=status.HTTP_401_UNAUTHORIZED)
        if request.user.id != int(pk) and not request.user.is_superuser:
            return Response({"detail": "Permission denied"}, status=status.HTTP_403_FORBIDDEN)

        file_obj = request.FILES.get('avatar')
        if not file_obj:
            return Response({"detail": "No avatar file provided. Upload using key 'avatar'."}, status=status.HTTP_400_BAD_REQUEST)

        raw_bytes = file_obj.read()
        if len(raw_bytes) > 2 * 1024 * 1024:
            return Response({"detail": "Avatar file size exceeds 2MB limit."}, status=status.HTTP_400_BAD_REQUEST)

        mime_type = file_obj.content_type or 'image/jpeg'
        allowed_mimes = {'image/jpeg', 'image/png', 'image/webp'}
        if mime_type not in allowed_mimes:
            return Response(
                {"detail": f"Unsupported image format '{mime_type}'. Allowed types: JPEG, PNG, WebP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        from django.utils.timezone import now as tz_now
        mime_type = file_obj.content_type or 'image/jpeg'

        avatar, _ = UserAvatar.objects.get_or_create(user_id=pk, defaults={
            'file_size': len(raw_bytes),
            'mime_type': mime_type,
            'image_data': raw_bytes,
            'updated_at': tz_now()
        })
        avatar.image_data = raw_bytes
        avatar.file_size = len(raw_bytes)
        avatar.mime_type = mime_type
        avatar.updated_at = tz_now()
        avatar.save()

        return Response({
            "success": True,
            "message": "Avatar uploaded successfully",
            "avatar_url": f"/api/v1/users/{pk}/avatar"
        })


class AdminUserMetaView(APIView):
    """Returns roles, org units, and positions for admin user management dropdowns."""
    from apps.common.permissions import IsHRAdmin
    permission_classes = [IsHRAdmin]

    def get(self, request):
        from apps.accounts.models import Role
        from apps.organization.models import OrgUnit, Position
        from apps.accounts.serializers import RoleSerializer

        # Every role in the ROLES table can be granted (teachers and students are told apart by user_type)
        roles = RoleSerializer(sorted(Role.objects.filter(code__in=ROLE_CODES), key=lambda r: ROLE_CODES.index(r.code)), many=True).data
        org_units = list(OrgUnit.objects.filter(is_active=True).order_by('name').values('id', 'code', 'name', 'unit_type'))
        positions = list(Position.objects.filter(is_active=True).order_by('title').values('id', 'code', 'title'))
        managers = list(User.objects.filter(is_active=True).order_by('first_name', 'last_name').values('id', 'username', 'first_name', 'last_name', 'email'))

        return Response({
            "roles": roles,
            "org_units": org_units,
            "positions": positions,
            "managers": managers,
        })


class AdminUserListCreateView(APIView):
    """Admin endpoint to list all users or create a new user with roles & org membership."""
    from apps.common.permissions import IsHRAdmin
    permission_classes = [IsHRAdmin]

    def get(self, request):
        from django.db.models import Q
        from apps.accounts.serializers import AdminUserListSerializer

        qs = User.objects.filter(deleted_at__isnull=True).prefetch_related(
            'user_roles__role',
            'memberships__org_unit',
            'memberships__position',
            'memberships__manager',
        ).order_by('-id')

        search = request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(username__icontains=search) |
                Q(email__icontains=search) |
                Q(first_name__icontains=search) |
                Q(last_name__icontains=search) |
                Q(first_name_km__icontains=search) |
                Q(last_name_km__icontains=search) |
                Q(employee_code__icontains=search)
            )

        status_filter = request.query_params.get('status', '').strip()
        if status_filter and status_filter != 'ALL':
            qs = qs.filter(status=status_filter)

        user_type = request.query_params.get('user_type', '').strip()
        if user_type and user_type != 'ALL':
            qs = qs.filter(user_type=user_type)

        role_code = request.query_params.get('role', '').strip()
        if role_code and role_code != 'ALL':
            qs = qs.filter(user_roles__role__code=role_code).distinct()

        return Response(AdminUserListSerializer(qs, many=True).data)

    def post(self, request):
        from django.db import transaction
        from django.utils import timezone
        from apps.accounts.models import Role, UserRole
        from apps.organization.models import UserOrgMembership
        from apps.accounts.serializers import AdminUserListSerializer

        data = request.data
        username = (data.get('username') or '').strip()
        email = (data.get('email') or '').strip()
        password = data.get('password') or ''

        if not username or not email or len(password) < 6:
            return Response(
                {"detail": "Username, email, and a password (min 6 chars) are required."},
                status=status.HTTP_400_BAD_REQUEST
            )
        if User.objects.filter(username=username).exists():
            return Response({"detail": "A user with this username already exists."}, status=status.HTTP_400_BAD_REQUEST)
        if User.objects.filter(email=email).exists():
            return Response({"detail": "A user with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)

        emp_code = (data.get('employee_code') or '').strip() or None
        if emp_code and User.objects.filter(employee_code=emp_code).exists():
            return Response({"detail": "A user with this employee code already exists."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            user = User(
                username=username,
                email=email,
                first_name=(data.get('first_name') or '').strip() or None,
                last_name=(data.get('last_name') or '').strip() or None,
                first_name_km=(data.get('first_name_km') or '').strip() or None,
                last_name_km=(data.get('last_name_km') or '').strip() or None,
                employee_code=emp_code,
                phone=(data.get('phone') or '').strip() or None,
                user_type=data.get('user_type') or 'STAFF',
                status=data.get('status') or 'ACTIVE',
                is_active=bool(data.get('is_active', True)),
                is_staff=bool(data.get('is_staff', False)),
                is_superuser=bool(data.get('is_superuser', False)) if request.user.is_superuser else False,
            )
            user.set_password(password)
            user.save()

            role_codes = data.get('role_codes')
            if isinstance(role_codes, list):
                for code in role_codes:
                    role_obj = Role.objects.filter(code=code).first()
                    if role_obj:
                        UserRole.objects.get_or_create(user=user, role=role_obj, defaults={'granted_by': request.user})
            else:
                for code in DEFAULT_ROLE_CODES:
                    role_obj = Role.objects.filter(code=code).first()
                    if role_obj:
                        UserRole.objects.get_or_create(user=user, role=role_obj, defaults={'granted_by': request.user})

            org_unit_id = data.get('org_unit_id')
            if org_unit_id:
                UserOrgMembership.objects.create(
                    user=user,
                    org_unit_id=int(org_unit_id),
                    position_id=int(data['position_id']) if data.get('position_id') else None,
                    manager_id=int(data['manager_id']) if data.get('manager_id') else None,
                    is_primary=True,
                    start_date=timezone.now().date(),
                )

        user = User.objects.prefetch_related('user_roles__role', 'memberships__org_unit', 'memberships__position', 'memberships__manager').get(pk=user.pk)
        log_action(request, 'CREATE_USER', 'USER', user.id, username=user.username)
        return Response(AdminUserListSerializer(user).data, status=status.HTTP_201_CREATED)


class AdminUserDetailView(APIView):
    """Admin endpoint to update a user's status, roles, org membership, or reset password."""
    from apps.common.permissions import IsHRAdmin
    permission_classes = [IsHRAdmin]

    def patch(self, request, pk):
        from django.db import transaction
        from django.utils import timezone
        from apps.accounts.models import Role, UserRole
        from apps.organization.models import UserOrgMembership
        from apps.accounts.serializers import AdminUserListSerializer

        user = get_object_or_404(User, pk=pk)
        data = request.data

        if user.is_superuser and not request.user.is_superuser:
            return Response({"detail": "Only a superuser can change a superuser account."}, status=status.HTTP_403_FORBIDDEN)

        if user.id == request.user.id and data.get('is_active') is False:
            return Response({"detail": "You cannot deactivate your own account."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            for field in ('first_name', 'last_name', 'first_name_km', 'last_name_km', 'phone', 'user_type', 'status'):
                if field in data:
                    setattr(user, field, data[field] if data[field] != '' else None)

            if 'email' in data and data['email']:
                if User.objects.filter(email=data['email']).exclude(pk=user.pk).exists():
                    return Response({"detail": "Email already in use by another user."}, status=status.HTTP_400_BAD_REQUEST)
                user.email = data['email'].strip()

            if 'employee_code' in data:
                emp_code = (data['employee_code'] or '').strip() or None
                if emp_code and User.objects.filter(employee_code=emp_code).exclude(pk=user.pk).exists():
                    return Response({"detail": "Employee code already in use."}, status=status.HTTP_400_BAD_REQUEST)
                user.employee_code = emp_code

            if 'is_active' in data:
                user.is_active = bool(data['is_active'])
            if 'is_staff' in data:
                user.is_staff = bool(data['is_staff'])
            if 'is_superuser' in data and request.user.is_superuser:
                if user.id == request.user.id and not data['is_superuser']:
                    return Response({"detail": "You cannot remove superuser from yourself."}, status=status.HTTP_400_BAD_REQUEST)
                user.is_superuser = bool(data['is_superuser'])

            new_password = data.get('password')
            if new_password:
                if len(new_password) < 6:
                    return Response({"detail": "Password must be at least 6 characters."}, status=status.HTTP_400_BAD_REQUEST)
                user.set_password(new_password)

            user.updated_at = timezone.now()
            user.save()

            if 'role_codes' in data and isinstance(data['role_codes'], list):
                desired = set(data['role_codes'])
                UserRole.objects.filter(user=user).exclude(role__code__in=desired).delete()
                for code in desired:
                    role_obj = Role.objects.filter(code=code).first()
                    if role_obj:
                        UserRole.objects.get_or_create(user=user, role=role_obj, defaults={'granted_by': request.user})

            if 'org_unit_id' in data:
                org_unit_id = data.get('org_unit_id')
                membership = user.memberships.filter(is_primary=True).first() or user.memberships.first()
                if org_unit_id:
                    pos_id = int(data['position_id']) if data.get('position_id') else None
                    mgr_id = int(data['manager_id']) if data.get('manager_id') else None
                    if mgr_id == user.id:
                        mgr_id = None
                    if membership:
                        membership.org_unit_id = int(org_unit_id)
                        membership.position_id = pos_id
                        membership.manager_id = mgr_id
                        membership.save()
                    else:
                        UserOrgMembership.objects.create(
                            user=user,
                            org_unit_id=int(org_unit_id),
                            position_id=pos_id,
                            manager_id=mgr_id,
                            is_primary=True,
                            start_date=timezone.now().date(),
                        )

        user = User.objects.prefetch_related('user_roles__role', 'memberships__org_unit', 'memberships__position', 'memberships__manager').get(pk=user.pk)
        log_action(request, 'UPDATE_USER', 'USER', user.id, username=user.username,
                   fields=sorted(k for k in data if k != 'password'), password_reset=bool(new_password))
        return Response(AdminUserListSerializer(user).data)

    def delete(self, request, pk):
        from django.db import transaction, DatabaseError
        from django.utils import timezone
        from apps.accounts.models import UserRole
        from apps.organization.models import UserOrgMembership
        from apps.notifications.models import Notification

        user = get_object_or_404(User, pk=pk)

        if user.id == request.user.id:
            return Response({"detail": "You cannot delete your own account."}, status=status.HTTP_400_BAD_REQUEST)

        if user.is_superuser and not request.user.is_superuser:
            return Response({"detail": "Only a superuser can delete a superuser account."}, status=status.HTTP_403_FORBIDDEN)

        log_action(request, 'DELETE_USER', 'USER', user.id, username=user.username)
        try:
            with transaction.atomic():
                UserAvatar.objects.filter(user=user).delete()
                UserRole.objects.filter(user=user).delete()
                UserOrgMembership.objects.filter(user=user).delete()
                Notification.objects.filter(user=user).delete()
                user.delete()
            return Response({"success": True, "message": f"User {user.username} permanently deleted."})
        except DatabaseError:
            # Preserve historical integrity if user is referenced by forms, cycles, evaluations, or audit logs
            user.is_active = False
            user.status = 'TERMINATED'
            user.deleted_at = timezone.now()
            user.updated_at = timezone.now()
            user.save(update_fields=['is_active', 'status', 'deleted_at', 'updated_at'])
            return Response({
                "success": True,
                "soft_deleted": True,
                "message": f"User {user.username} archived and removed (historical evaluation records preserved)."
            })


class AdminUserUnlockView(APIView):
    """Admin endpoint to unlock a locked user account and reset failed login attempts."""
    from apps.common.permissions import IsHRAdmin
    permission_classes = [IsHRAdmin]

    def post(self, request, pk):
        from django.utils import timezone
        from apps.accounts.serializers import AdminUserListSerializer

        user = get_object_or_404(User, pk=pk)
        user.failed_login_count = 0
        user.locked_until = None
        user.is_active = True
        if user.status in ('INACTIVE', 'SUSPENDED'):
            user.status = 'ACTIVE'
        user.updated_at = timezone.now()
        user.save(update_fields=['failed_login_count', 'locked_until', 'is_active', 'status', 'updated_at'])

        user = User.objects.prefetch_related('user_roles__role', 'memberships__org_unit', 'memberships__position', 'memberships__manager').get(pk=user.pk)
        return Response({
            "success": True,
            "message": f"Account {user.username} unlocked.",
            "user": AdminUserListSerializer(user).data,
        })
