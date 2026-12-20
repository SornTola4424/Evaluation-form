from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from drf_spectacular.utils import extend_schema_field
from django.contrib.auth import authenticate
from django.utils import timezone
from datetime import timedelta
from apps.accounts.models import User, Role, UserAvatar
from apps.audit.models import SystemSetting

class RoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Role
        fields = ['id', 'code', 'name', 'description', 'is_system']

class UserAvatarSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserAvatar
        fields = ['mime_type', 'file_size', 'etag', 'updated_at']

class UserProfileSerializer(serializers.ModelSerializer):
    roles = serializers.SerializerMethodField()
    full_name = serializers.CharField(read_only=True)
    full_name_km = serializers.CharField(read_only=True)
    avatar_url = serializers.SerializerMethodField()
    teacher_id = serializers.PrimaryKeyRelatedField(
        source='teacher',
        queryset=User.objects.filter(is_active=True),
        allow_null=True,
        required=False,
    )
    teacher_name = serializers.SerializerMethodField()
    has_team = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name',
            'first_name_km', 'last_name_km', 'full_name', 'full_name_km',
            'employee_code', 'gender', 'date_of_birth', 'phone',
            'user_type', 'status', 'language', 'timezone',
            'teacher_id', 'teacher_name',
            'is_staff', 'is_superuser', 'roles', 'has_team', 'avatar_url',
            'date_joined', 'last_login'
        ]
        read_only_fields = ['id', 'username', 'email', 'is_staff', 'is_superuser', 'date_joined', 'last_login']

    def get_teacher_name(self, obj) -> str | None:
        return obj.teacher.get_full_name() if obj.teacher else None

    def get_has_team(self, obj) -> bool:
        """True when someone reports to this user, whatever roles the user holds."""
        from apps.organization.models import UserOrgMembership
        return UserOrgMembership.objects.filter(manager=obj, end_date__isnull=True).exists()

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_roles(self, obj) -> list[str]:
        return obj.get_role_codes()

    @extend_schema_field(serializers.CharField())
    def get_avatar_url(self, obj) -> str:
        return f"/api/v1/users/{obj.id}/avatar"

class UserSummarySerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    full_name_km = serializers.CharField(read_only=True)
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'full_name', 'full_name_km', 'employee_code', 'user_type', 'avatar_url']

    @extend_schema_field(serializers.CharField())
    def get_avatar_url(self, obj) -> str:
        return f"/api/v1/users/{obj.id}/avatar"

class UserRegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = [
            'username', 'email', 'password', 'first_name', 'last_name',
            'first_name_km', 'last_name_km', 'phone', 'gender', 'user_type'
        ]

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value

    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("A user with this email address already exists.")
        return value

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.status = 'ACTIVE'
        user.is_active = True
        user.save()

        # Assign default University role based on user_type (TEACHER or STUDENT)
        try:
            from apps.accounts.models import Role, UserRole
            target_code = 'TEACHER' if user.user_type == 'TEACHER' else 'STUDENT'
            role_obj = Role.objects.filter(code=target_code).first()
            if role_obj:
                UserRole.objects.get_or_create(user=user, role=role_obj)
        except Exception:
            pass

        return user

class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Custom JWT serializer with account lockout protection and rich user payload.
    """
    def validate(self, attrs):
        username = attrs.get('username')
        password = attrs.get('password')

        try:
            user = User.objects.get(username=username)
        except User.DoesNotExist:
            raise serializers.ValidationError({"detail": "No active account found with the given credentials"})

        # Check account lockout
        if user.locked_until and user.locked_until > timezone.now():
            minutes_left = int((user.locked_until - timezone.now()).total_seconds() / 60) + 1
            raise serializers.ValidationError({
                "detail": f"Account is locked due to too many failed attempts. Try again in {minutes_left} minutes."
            })

        # Check credentials
        if not user.check_password(password):
            user.failed_login_count += 1
            max_failed = int(SystemSetting.get_setting('security.max_failed_logins', 5))
            lock_minutes = int(SystemSetting.get_setting('security.lock_minutes', 15))

            if user.failed_login_count >= max_failed:
                user.locked_until = timezone.now() + timedelta(minutes=lock_minutes)
                user.save(update_fields=['failed_login_count', 'locked_until'])
                raise serializers.ValidationError({
                    "detail": f"Account locked for {lock_minutes} minutes due to {max_failed} consecutive failed logins."
                })
            else:
                user.save(update_fields=['failed_login_count'])
                remaining = max_failed - user.failed_login_count
                raise serializers.ValidationError({
                    "detail": f"Invalid password. {remaining} attempt(s) remaining before account lockout."
                })

        if not user.is_active:
            raise serializers.ValidationError({"detail": "User account is inactive."})

        # Reset failed login count and update last_login
        user.failed_login_count = 0
        user.locked_until = None
        user.last_login = timezone.now()
        user.save(update_fields=['failed_login_count', 'locked_until', 'last_login'])

        data = super().validate(attrs)
        data['user'] = UserProfileSerializer(user).data
        return data

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['username'] = user.username
        token['email'] = user.email
        token['roles'] = user.get_role_codes()
        token['is_superuser'] = user.is_superuser
        token['is_staff'] = user.is_staff
        return token


class AdminUserListSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    full_name_km = serializers.CharField(read_only=True)
    roles = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()
    is_locked = serializers.SerializerMethodField()
    org_unit_id = serializers.SerializerMethodField()
    org_unit_name = serializers.SerializerMethodField()
    position_id = serializers.SerializerMethodField()
    position_title = serializers.SerializerMethodField()
    manager_id = serializers.SerializerMethodField()
    manager_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name',
            'first_name_km', 'last_name_km', 'full_name', 'full_name_km',
            'employee_code', 'phone', 'gender', 'user_type', 'status',
            'is_active', 'is_staff', 'is_superuser', 'failed_login_count',
            'locked_until', 'is_locked', 'roles', 'avatar_url',
            'org_unit_id', 'org_unit_name', 'position_id', 'position_title',
            'manager_id', 'manager_name', 'last_login', 'date_joined',
        ]

    def _primary_membership(self, obj):
        if hasattr(obj, '_prefetched_objects_cache') and 'memberships' in obj._prefetched_objects_cache:
            all_m = list(obj.memberships.all())
            primary = [m for m in all_m if m.is_primary]
            return primary[0] if primary else (all_m[0] if all_m else None)
        return obj.memberships.select_related('org_unit', 'position', 'manager').filter(is_primary=True).first() or obj.memberships.select_related('org_unit', 'position', 'manager').first()

    def get_roles(self, obj) -> list[str]:
        if hasattr(obj, '_prefetched_objects_cache') and 'user_roles' in obj._prefetched_objects_cache:
            return list(dict.fromkeys(ur.role.code for ur in obj.user_roles.all() if ur.role))
        return list(dict.fromkeys(obj.get_role_codes()))

    def get_avatar_url(self, obj) -> str:
        return f"/api/v1/users/{obj.id}/avatar"

    def get_is_locked(self, obj) -> bool:
        return bool(obj.locked_until and obj.locked_until > timezone.now())

    def get_org_unit_id(self, obj):
        m = self._primary_membership(obj)
        return m.org_unit_id if m else None

    def get_org_unit_name(self, obj):
        m = self._primary_membership(obj)
        return m.org_unit.name if m and m.org_unit else None

    def get_position_id(self, obj):
        m = self._primary_membership(obj)
        return m.position_id if m else None

    def get_position_title(self, obj):
        m = self._primary_membership(obj)
        return m.position.title if m and m.position else None

    def get_manager_id(self, obj):
        m = self._primary_membership(obj)
        return m.manager_id if m else None

    def get_manager_name(self, obj):
        m = self._primary_membership(obj)
        return m.manager.get_full_name() if m and m.manager else None
