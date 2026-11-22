from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin

class FormStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    PUBLISHED = 'PUBLISHED', 'Published'
    ARCHIVED = 'ARCHIVED', 'Archived'

class QuestionType(models.TextChoices):
    RATING = 'RATING', 'Rating Scale'
    SINGLE_CHOICE = 'SINGLE_CHOICE', 'Single Choice'
    MULTI_CHOICE = 'MULTI_CHOICE', 'Multiple Choice'
    TEXT = 'TEXT', 'Open Text'
    BOOLEAN = 'BOOLEAN', 'Yes / No'

class RatingScale(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=100)
    min_value = models.IntegerField(default=1)
    max_value = models.IntegerField(default=5)
    step = models.DecimalField(max_digits=3, decimal_places=2, default=1.0)

    class Meta:
        managed = False
        db_table = 'rating_scales'

    def __str__(self):
        return f"{self.name} ({self.min_value}-{self.max_value})"

class RatingScaleLevel(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    scale = models.ForeignKey(RatingScale, on_delete=models.DO_NOTHING, db_column='scale_id', related_name='levels')
    level_value = models.IntegerField()
    label = models.CharField(max_length=100)
    label_km = models.CharField(max_length=100, null=True, blank=True)
    description = models.CharField(max_length=500, null=True, blank=True)
    sort_order = models.IntegerField(default=1)

    class Meta:
        managed = False
        db_table = 'rating_scale_levels'

class RatingBand(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='cycle_id', related_name='rating_bands')
    grade_code = models.CharField(max_length=10)
    label = models.CharField(max_length=100)
    min_score = models.DecimalField(max_digits=5, decimal_places=2)
    max_score = models.DecimalField(max_digits=5, decimal_places=2)
    color_hex = models.CharField(max_length=7, default='#16a34a')

    class Meta:
        managed = False
        db_table = 'rating_bands'

class Competency(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=150)
    name_km = models.CharField(max_length=150, null=True, blank=True)
    category = models.CharField(max_length=50)
    description = models.TextField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        managed = False
        db_table = 'competencies'
        verbose_name_plural = 'Competencies'

    def __str__(self):
        return f"{self.name} ({self.code})"

class EvaluationForm(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    code = models.CharField(max_length=50)
    title = models.CharField(max_length=200)
    title_km = models.CharField(max_length=200, null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    version = models.IntegerField(default=1)
    status = models.CharField(max_length=20, choices=FormStatus.choices, default=FormStatus.DRAFT)
    total_weight = models.DecimalField(max_digits=5, decimal_places=2, default=100.0)
    evaluation_type = models.ForeignKey('cycles.EvaluationType', on_delete=models.DO_NOTHING, db_column='evaluation_type_id', related_name='forms')
    created_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='created_by', related_name='created_forms')
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)
    deleted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'evaluation_forms'
        unique_together = (('code', 'version'),)

    def __str__(self):
        return f"{self.title} v{self.version} ({self.status})"

class FormSection(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    form = models.ForeignKey(EvaluationForm, on_delete=models.DO_NOTHING, db_column='form_id', related_name='sections')
    title = models.CharField(max_length=200)
    title_km = models.CharField(max_length=200, null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=0.0)
    sort_order = models.IntegerField(default=1)

    class Meta:
        managed = False
        db_table = 'form_sections'

class FormQuestion(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    section = models.ForeignKey(FormSection, on_delete=models.DO_NOTHING, db_column='section_id', related_name='questions')
    question_text = models.TextField()
    question_text_km = models.TextField(null=True, blank=True)
    question_type = models.CharField(max_length=30, choices=QuestionType.choices)
    is_required = models.BooleanField(default=True)
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=1.0)
    sort_order = models.IntegerField(default=1)
    rating_scale = models.ForeignKey(RatingScale, on_delete=models.DO_NOTHING, null=True, blank=True, db_column='rating_scale_id', related_name='questions')
    competency = models.ForeignKey(Competency, on_delete=models.DO_NOTHING, null=True, blank=True, db_column='competency_id', related_name='questions')
    allow_comments = models.BooleanField(default=False)
    guidance_notes = models.TextField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'form_questions'

class QuestionOption(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    question = models.ForeignKey(FormQuestion, on_delete=models.DO_NOTHING, db_column='question_id', related_name='options')
    option_text = models.CharField(max_length=255)
    option_text_km = models.CharField(max_length=255, null=True, blank=True)
    score_value = models.DecimalField(max_digits=5, decimal_places=2, default=0.0)
    sort_order = models.IntegerField(default=1)

    class Meta:
        managed = False
        db_table = 'question_options'
