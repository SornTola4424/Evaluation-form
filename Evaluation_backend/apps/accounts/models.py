from django.db import models
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager
from django.utils.timezone import now as tz_now
from apps.common.models import OracleEmptyStringCleanMixin

class UserManager(BaseUserManager):
    def create_user(self, username, email, password=None, **extra_fields):
        if not username:
            raise ValueError('The Username field must be set')
        if not email:
            raise ValueError('The Email field must be set')
        email = self.normalize_email(email)
        user = self.model(username=username, email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, username, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('status', 'ACTIVE')
        extra_fields.setdefault('user_type', 'STAFF')

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')

        return self.create_user(username, email, password, **extra_fields)

# The only three roles. Teachers and students are told apart by user_type, not by role.
HR = 'HR'            # runs the system: users, forms, cycles, results, reports, settings
MANAGER = 'MANAGER'  # reviews and approves their team
STAFF = 'STAFF'      # fills in evaluations, sees their own results
ROLE_CODES = (HR, MANAGER, STAFF)
ADMIN_ROLE_CODES = (HR,)
# Role every new account gets unless HR chooses others
DEFAULT_ROLE_CODES = (STAFF,)


class Gender(models.TextChoices):
    MALE = 'MALE', 'Male'
    FEMALE = 'FEMALE', 'Female'
    OTHER = 'OTHER', 'Other'

class UserType(models.TextChoices):
    STAFF = 'STAFF', 'Staff'
    STUDENT = 'STUDENT', 'Student'
    TEACHER = 'TEACHER', 'Teacher'
    EXTERNAL = 'EXTERNAL', 'External'

class UserStatus(models.TextChoices):
    ACTIVE = 'ACTIVE', 'Active'
    INACTIVE = 'INACTIVE', 'Inactive'
    SUSPENDED = 'SUSPENDED', 'Suspended'
    TERMINATED = 'TERMINATED', 'Terminated'

class User(AbstractBaseUser, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    password = models.CharField(max_length=255)
    last_login = models.DateTimeField(null=True, blank=True)
    is_superuser = models.BooleanField(default=False)
    username = models.CharField(max_length=150, unique=True)
    first_name = models.CharField(max_length=150, null=True, blank=True)
    last_name = models.CharField(max_length=150, null=True, blank=True)
    email = models.CharField(max_length=255, unique=True)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    date_joined = models.DateTimeField(default=tz_now)

    employee_code = models.CharField(max_length=50, unique=True, null=True, blank=True)
    first_name_km = models.CharField(max_length=150, null=True, blank=True)
    last_name_km = models.CharField(max_length=150, null=True, blank=True)
    gender = models.CharField(max_length=10, choices=Gender.choices, null=True, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    phone = models.CharField(max_length=30, null=True, blank=True)
    user_type = models.CharField(max_length=20, choices=UserType.choices, default=UserType.STAFF)
    hire_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=UserStatus.choices, default=UserStatus.ACTIVE)
    language = models.CharField(max_length=5, default='en')
    timezone = models.CharField(max_length=50, default='Asia/Phnom_Penh')

    failed_login_count = models.IntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    email_verified_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(default=tz_now)
    updated_at = models.DateTimeField(default=tz_now)
    deleted_at = models.DateTimeField(null=True, blank=True)
    teacher = models.ForeignKey('self', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='teacher_id', related_name='students')

    objects = UserManager()

    USERNAME_FIELD = 'username'
    EMAIL_FIELD = 'email'
    REQUIRED_FIELDS = ['email']

    class Meta:
        managed = False
        db_table = 'users'
        verbose_name = 'User'
        verbose_name_plural = 'Users'

    def __str__(self):
        return f"{self.username} ({self.email})"

    def get_full_name(self):
        name = f"{self.first_name or ''} {self.last_name or ''}".strip()
        return name if name else self.username

    def get_short_name(self):
        return self.first_name if self.first_name else self.username

    @property
    def full_name(self):
        return self.get_full_name()

    @property
    def employee_id(self):
        return self.employee_code

    @property
    def department(self):
        if hasattr(self, '_prefetched_objects_cache') and 'memberships' in self._prefetched_objects_cache:
            all_m = list(self.memberships.all())
            primary = [m for m in all_m if m.is_primary]
            m = primary[0] if primary else (all_m[0] if all_m else None)
            return m.org_unit.name if m and m.org_unit else "Engineering"
        m = self.memberships.select_related('org_unit').filter(is_primary=True).first()
        if not m:
            m = self.memberships.select_related('org_unit').first()
        return m.org_unit.name if m and m.org_unit else "Engineering"

    @property
    def position_title(self):
        if hasattr(self, '_prefetched_objects_cache') and 'memberships' in self._prefetched_objects_cache:
            all_m = list(self.memberships.all())
            primary = [m for m in all_m if m.is_primary]
            m = primary[0] if primary else (all_m[0] if all_m else None)
            return m.position.title if m and m.position else "Software Engineer"
        m = self.memberships.select_related('position').filter(is_primary=True).first()
        if not m:
            m = self.memberships.select_related('position').first()
        return m.position.title if m and m.position else "Software Engineer"

    def has_perm(self, perm, obj=None):
        if self.is_superuser:
            return True
        return self.has_perm_code(perm)

    def has_module_perms(self, app_label):
        return self.is_staff or self.is_superuser

    def get_role_codes(self):
        return list(UserRole.objects.filter(user_id=self.id).values_list('role__code', flat=True))

    def has_role(self, role_code: str) -> bool:
        if self.is_superuser:
            return True
        return UserRole.objects.filter(user_id=self.id, role__code=role_code).exists()

    def has_any_role(self, role_codes) -> bool:
        if self.is_superuser:
            return True
        return UserRole.objects.filter(user_id=self.id, role__code__in=role_codes).exists()

    def has_perm_code(self, perm_code: str) -> bool:
        if self.is_superuser:
            return True
        return RolePermission.objects.filter(
            role__user_roles__user_id=self.id,
            permission__code=perm_code
        ).exists()

class Role(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=500, null=True, blank=True)
    is_system = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=tz_now)

    class Meta:
        managed = False
        db_table = 'roles'

    def __str__(self):
        return f"{self.name} ({self.code})"

class Permission(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=100, unique=True)
    name = models.CharField(max_length=150)
    module = models.CharField(max_length=50)
    description = models.CharField(max_length=500, null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'permissions'

    def __str__(self):
        return f"[{self.module}] {self.name} ({self.code})"

class RolePermission(models.Model):
    id = models.BigAutoField(primary_key=True)
    role = models.ForeignKey(Role, on_delete=models.CASCADE, db_column='role_id', related_name='role_permissions')
    permission = models.ForeignKey(Permission, on_delete=models.CASCADE, db_column='permission_id', related_name='permission_roles')

    class Meta:
        managed = False
        db_table = 'role_permissions'
        unique_together = (('role', 'permission'),)

class UserRole(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, db_column='user_id', related_name='user_roles')
    role = models.ForeignKey(Role, on_delete=models.CASCADE, db_column='role_id', related_name='user_roles')
    org_unit = models.ForeignKey('organization.OrgUnit', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='org_unit_id')
    granted_by = models.ForeignKey(User, on_delete=models.DO_NOTHING, null=True, blank=True, db_column='granted_by', related_name='roles_granted')
    granted_at = models.DateTimeField(default=tz_now)

    class Meta:
        managed = False
        db_table = 'user_roles'
        unique_together = (('user', 'role', 'org_unit'),)

class UserAvatar(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.OneToOneField(User, on_delete=models.CASCADE, db_column='user_id', related_name='avatar')
    image_data = models.BinaryField(editable=False)
    thumb_data = models.BinaryField(editable=False, null=True, blank=True, db_column='thumb_data')
    mime_type = models.CharField(max_length=50, default='image/jpeg')
    file_size = models.IntegerField()
    updated_at = models.DateTimeField(default=tz_now)

    @property
    def etag(self):
        import hashlib
        return f'"{hashlib.md5(bytes(self.image_data)).hexdigest()}"'

    class Meta:
        managed = False
        db_table = 'user_avatars'
