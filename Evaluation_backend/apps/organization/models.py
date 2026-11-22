from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin

class UnitType(models.TextChoices):
    UNIVERSITY = 'UNIVERSITY', 'University'
    FACULTY = 'FACULTY', 'Faculty'
    DEPARTMENT = 'DEPARTMENT', 'Department'
    OFFICE = 'OFFICE', 'Office'
    DIVISION = 'DIVISION', 'Division'
    TEAM = 'TEAM', 'Team'

class OrgUnit(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=200)
    name_km = models.CharField(max_length=200, null=True, blank=True)
    unit_type = models.CharField(max_length=30, default='DEPARTMENT')
    parent = models.ForeignKey('self', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='parent_id', related_name='children')
    manager = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='head_user_id', related_name='managed_units')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'org_units'
        verbose_name = 'Organization Unit'
        verbose_name_plural = 'Organization Units'

    def __str__(self):
        return f"{self.name} ({self.code})"

class Position(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    title = models.CharField(max_length=200)
    title_km = models.CharField(max_length=200, null=True, blank=True)
    job_level = models.IntegerField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        managed = False
        db_table = 'positions'

    def __str__(self):
        return f"{self.title} ({self.code})"

class UserOrgMembership(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='user_id', related_name='memberships')
    org_unit = models.ForeignKey(OrgUnit, on_delete=models.DO_NOTHING, db_column='org_unit_id', related_name='memberships')
    position = models.ForeignKey(Position, on_delete=models.DO_NOTHING, null=True, blank=True, db_column='position_id', related_name='memberships')
    manager = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='manager_id', related_name='managed_memberships')
    is_primary = models.BooleanField(default=True)
    start_date = models.DateField(default=timezone.now)
    end_date = models.DateField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'user_org_memberships'
