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

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name',
            'first_name_km', 'last_name_km', 'full_name', 'full_name_km',
            'employee_code', 'gender', 'date_of_birth', 'phone',
            'user_type', 'status', 'language', 'timezone',
            'is_staff', 'is_superuser', 'roles', 'avatar_url',
            'date_joined', 'last_login'
        ]
        read_only_fields = ['id', 'username', 'email', 'is_staff', 'is_superuser', 'date_joined', 'last_login']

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
