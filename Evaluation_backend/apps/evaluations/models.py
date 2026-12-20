from django.db import models
from django.utils import timezone
from apps.common.models import OracleEmptyStringCleanMixin
from apps.cycles.models import RelationshipType

class AssignmentStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
    SUBMITTED = 'SUBMITTED', 'Submitted'
    OVERDUE = 'OVERDUE', 'Overdue'
    EXEMPTED = 'EXEMPTED', 'Exempted'
    CANCELLED = 'CANCELLED', 'Cancelled'

class EvaluationStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    SUBMITTED = 'SUBMITTED', 'Submitted'
    ACKNOWLEDGED = 'ACKNOWLEDGED', 'Acknowledged'

class NominationStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    APPROVED = 'APPROVED', 'Approved'
    REJECTED = 'REJECTED', 'Rejected'

class EvaluationAssignment(models.Model):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id', related_name='assignments')
    form = models.ForeignKey('forms.EvaluationForm', on_delete=models.DO_NOTHING, db_column='form_id', related_name='assignments')
    evaluator = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='evaluator_id', related_name='given_assignments')
    evaluatee = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='evaluatee_id', related_name='received_assignments')
    relationship_type = models.CharField(max_length=20, choices=RelationshipType.choices)
    course_offering = models.ForeignKey('cycles.CourseOffering', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='course_offering_id')
    status = models.CharField(max_length=20, choices=AssignmentStatus.choices, default=AssignmentStatus.PENDING)
    assigned_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='assigned_by', related_name='created_assignments')
    assignment_source = models.CharField(max_length=20, default='AUTO')
    due_date = models.DateField()
    decline_reason = models.CharField(max_length=500, null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'evaluation_assignments'

    def __str__(self):
        return f"Assignment #{self.id}: {self.evaluator} -> {self.evaluatee} ({self.relationship_type})"

class PeerNomination(models.Model):
    id = models.BigAutoField(primary_key=True)
    cycle = models.ForeignKey('cycles.EvaluationCycle', on_delete=models.DO_NOTHING, db_column='cycle_id')
    nominee = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='nominee_id', related_name='peer_nominations_received')
    peer = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='peer_id', related_name='peer_nominations_given')
    status = models.CharField(max_length=20, choices=NominationStatus.choices, default=NominationStatus.PENDING)
    approved_by = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='approved_by')
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'peer_nominations'

class Evaluation(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    assignment = models.OneToOneField(EvaluationAssignment, on_delete=models.DO_NOTHING, db_column='assignment_id', related_name='evaluation')
    status = models.CharField(max_length=20, choices=EvaluationStatus.choices, default=EvaluationStatus.DRAFT)
    overall_score = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    overall_comment = models.TextField(null=True, blank=True)
    strengths = models.TextField(null=True, blank=True)
    improvements = models.TextField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    locked_at = models.DateTimeField(null=True, blank=True)
    ip_address = models.CharField(max_length=45, null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    @property
    def total_score(self):
        return self.overall_score

    @property
    def general_comment(self):
        return self.overall_comment

    @property
    def areas_for_improvement(self):
        return self.improvements

    class Meta:
        managed = False
        db_table = 'evaluations'

    def __str__(self):
        return f"Evaluation #{self.id} (Status: {self.status})"

class EvaluationAnswer(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    evaluation = models.ForeignKey(Evaluation, on_delete=models.DO_NOTHING, db_column='evaluation_id', related_name='answers')
    question = models.ForeignKey('forms.FormQuestion', on_delete=models.DO_NOTHING, db_column='question_id')
    rating_value = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    option = models.ForeignKey('forms.QuestionOption', on_delete=models.DO_NOTHING, null=True, blank=True, db_column='option_id')
    text_value = models.TextField(null=True, blank=True)
    number_value = models.DecimalField(max_digits=15, decimal_places=4, null=True, blank=True)
    bool_value = models.BooleanField(null=True, blank=True)
    date_value = models.DateField(null=True, blank=True)
    comment_text = models.TextField(null=True, blank=True)
    is_not_applicable = models.BooleanField(default=False)
    answered_at = models.DateTimeField(default=timezone.now)

    @property
    def score_value(self):
        return self.rating_value

    @property
    def selected_option(self):
        return self.option

    @property
    def text_answer(self):
        return self.text_value

    class Meta:
        managed = False
        db_table = 'evaluation_answers'

class EvaluationComment(models.Model, OracleEmptyStringCleanMixin):
    id = models.BigAutoField(primary_key=True)
    evaluation = models.ForeignKey(Evaluation, on_delete=models.DO_NOTHING, db_column='evaluation_id', related_name='comments')
    author = models.ForeignKey('accounts.User', on_delete=models.DO_NOTHING, db_column='author_id')
    body = models.TextField()
    # INTERNAL comments are never shown to the person being evaluated
    visibility = models.CharField(max_length=20, default='INTERNAL')
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = 'evaluation_comments'

class EvaluationSectionScore(models.Model):
    evaluation = models.ForeignKey(Evaluation, on_delete=models.DO_NOTHING, db_column='evaluation_id', related_name='section_scores')
    section = models.ForeignKey('forms.FormSection', on_delete=models.DO_NOTHING, db_column='section_id')
    raw_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    weighted_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'evaluation_section_scores'
        unique_together = (('evaluation', 'section'),)
