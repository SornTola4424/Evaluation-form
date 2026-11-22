from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin

class CycleStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    ACTIVE = 'ACTIVE', 'Active'
    CALCULATING = 'CALCULATING', 'Calculating'
    CALCULATED = 'CALCULATED', 'Calculated'
    CALIBRATION = 'CALIBRATION', 'Calibration'
    PUBLISHED = 'PUBLISHED', 'Published'
    CLOSED = 'CLOSED', 'Closed'
    ARCHIVED = 'ARCHIVED', 'Archived'

class RelationshipType(models.TextChoices):
    SELF = 'SELF', 'Self'
    MANAGER = 'MANAGER', 'Manager'
    PEER = 'PEER', 'Peer'
    SUBORDINATE = 'SUBORDINATE', 'Subordinate'
    STUDENT = 'STUDENT', 'Student'
    EXTERNAL = 'EXTERNAL', 'External'

class AcademicPeriod(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=100)
    academic_year = models.CharField(max_length=20)
    semester = models.CharField(max_length=20)
    start_date = models.DateField()
    end_date = models.DateField()
    is_active = models.BooleanField(default=True)

    class Meta:
        managed = False
        db_table = 'academic_periods'

    def __str__(self):
        return f"{self.name} ({self.code})"

class Course(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=150)
    name_km = models.CharField(max_length=150, null=True, blank=True)
    credits = models.IntegerField(default=3)
    is_active = models.BooleanField(default=True)

    class Meta:
        managed = False
        db_table = 'courses'

    def __str__(self):
        return f"{self.name} ({self.code})"

class CourseOffering(models.Model):
    id = models.BigAutoField(primary_key=True)
    course = models.ForeignKey(Course, on_delete=models.DO_NOTHING, db_column='course_id', related_name='offerings')
    academic_period = models.ForeignKey(AcademicPeriod, on_delete=models.DO_NOTHING, db_column='academic_period_id', related_name='offerings')
    teacher = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='teacher_id', related_name='course_teachings')
    section = models.CharField(max_length=20, default='1')

    class Meta:
        managed = False
        db_table = 'course_offerings'

class CourseEnrollment(models.Model):
    id = models.BigAutoField(primary_key=True)
    offering = models.ForeignKey(CourseOffering, on_delete=models.DO_NOTHING, db_column='offering_id', related_name='enrollments')
    student = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='student_id', related_name='course_enrollments')
    enrolled_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'course_enrollments'
        unique_together = (('offering', 'student'),)

class EvaluationType(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=500, null=True, blank=True)
    is_anonymous_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        managed = False
        db_table = 'evaluation_types'

    def __str__(self):
        return self.name

class EvaluationCycle(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=200)
    name_km = models.CharField(max_length=200, null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    evaluation_type = models.ForeignKey(EvaluationType, on_delete=models.DO_NOTHING, db_column='evaluation_type_id', related_name='cycles')
    academic_period = models.ForeignKey(AcademicPeriod, on_delete=models.DO_NOTHING, null=True, blank=True, db_column='academic_period_id', related_name='cycles')
    start_date = models.DateField()
    end_date = models.DateField()
    due_date = models.DateField()
    status = models.CharField(max_length=20, choices=CycleStatus.choices, default=CycleStatus.DRAFT)
    is_anonymous = models.BooleanField(default=False)

    self_eval_weight = models.DecimalField(max_digits=5, decimal_places=2, default=0.10)
    manager_weight = models.DecimalField(max_digits=5, decimal_places=2, default=0.50)
    peer_weight = models.DecimalField(max_digits=5, decimal_places=2, default=0.20)
    subordinate_weight = models.DecimalField(max_digits=5, decimal_places=2, default=0.20)
    student_weight = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)

    created_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='created_by', related_name='created_cycles')
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'evaluation_cycles'

    def __str__(self):
        return f"{self.name} ({self.status})"

class CycleScope(models.Model):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey(EvaluationCycle, on_delete=models.DO_NOTHING, db_column='cycle_id', related_name='scopes')
    org_unit = models.ForeignKey('organization.OrgUnit', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='org_unit_id')
    position = models.ForeignKey('organization.Position', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='position_id')
    include_sub_units = models.BooleanField(default=True)

    class Meta:
        managed = False
        db_table = 'cycle_scopes'

class CycleForm(models.Model):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey(EvaluationCycle, on_delete=models.DO_NOTHING, db_column='cycle_id', related_name='cycle_forms')
    form = models.ForeignKey('forms.EvaluationForm', on_delete=models.DO_NOTHING, db_column='form_id')
    relationship_type = models.CharField(max_length=20, choices=RelationshipType.choices)
    target_role = models.ForeignKey('accounts.Role', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='target_role_id')

    class Meta:
        managed = False
        db_table = 'cycle_forms'
