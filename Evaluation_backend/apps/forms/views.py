from django.db.models import Count
from django.utils import timezone
from django.db import transaction
import uuid
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from drf_spectacular.utils import extend_schema

from .models import (
    RatingScale,
    RatingScaleLevel,
    Competency,
    EvaluationForm,
    FormSection,
    FormQuestion,
    QuestionOption
)
from .serializers import (
    CompetencySerializer,
    RatingScaleSerializer,
    EvaluationFormListSerializer,
    EvaluationFormDetailSerializer,
    CreateEvaluationFormSerializer,
    CreateSectionSerializer,
    CreateQuestionSerializer,
    FormQuestionSerializer
)
from apps.accounts.models import ADMIN_ROLE_CODES, User
from apps.cycles.models import EvaluationCycle, EvaluationType, CycleForm, RelationshipType, survey_cycle_code
from apps.evaluations.models import (
    EvaluationAssignment,
    Evaluation,
    EvaluationAnswer,
    EvaluationSectionScore,
    AssignmentStatus,
    EvaluationStatus
)
from apps.evaluations.services.oracle_procs import OracleEvaluationProcs
from apps.evaluations.services.validation import validate_answers
from apps.evaluations.services.answers import answer_rows
from apps.evaluations.serializers import EvaluationSaveAnswersSerializer

IN_USE = "{} cannot be deleted: it already has answers or is used in a review cycle."


def ensure_unused(what, *querysets):
    """Answers and cycles point at forms, sections and questions; Oracle would refuse the delete."""
    if any(qs.exists() for qs in querysets):
        raise ValidationError(IN_USE.format(what))


def ensure_not_published(form):
    """People may be answering a published form, so its questions stay as they are."""
    if form.status == 'PUBLISHED':
        raise ValidationError("This form is published. Unpublish it before changing its sections or questions.")


def ensure_has_questions(has_questions):
    if not has_questions:
        raise ValidationError("Add at least one question before publishing this form.")


def is_admin(user):
    if user.is_staff or user.is_superuser:
        return True
    if hasattr(user, 'has_any_role') and user.has_any_role(ADMIN_ROLE_CODES):
        return True
    return False

class EvaluationFormListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationFormListSerializer(many=True)})
    def get(self, request):
        qs = EvaluationForm.objects.select_related('evaluation_type', 'created_by')

        scope = request.query_params.get('scope')
        author_id = request.query_params.get('author_id')
        if scope == 'templates':
            # Public / institution-wide published templates
            qs = qs.filter(status='PUBLISHED')
        elif scope == 'all' and is_admin(request.user):
            # Admins explicitly inspecting all forms across all accounts
            pass
        elif author_id and is_admin(request.user):
            # Admin filtering by specific user / author
            qs = qs.filter(created_by_id=author_id)
        else:
            # STRICT MULTI-USER DATA ISOLATION (Account 1, Account 2, ..., Account N):
            # By default, EVERY user strictly sees only the forms created by themselves!
            # Account 1 sees only Account 1's forms; Account 2 sees only Account 2's forms.
            # No default data, no cross-account form leakage.
            qs = qs.filter(created_by=request.user)

        qs = qs.order_by('-updated_at', '-id')
        forms = list(qs)

        # Batch counts to avoid N+1
        sec_counts = dict(FormSection.objects.values('form_id').annotate(c=Count('id')).values_list('form_id', 'c'))
        q_counts = dict(FormQuestion.objects.values('section__form_id').annotate(c=Count('id')).values_list('section__form_id', 'c'))

        for f in forms:
            f._sections_count = sec_counts.get(f.id, 0)
            f._questions_count = q_counts.get(f.id, 0)

        serializer = EvaluationFormListSerializer(forms, many=True, context={'request': request})
        return Response(serializer.data)

    @extend_schema(request=CreateEvaluationFormSerializer, responses={201: EvaluationFormDetailSerializer})
    def post(self, request):
        serializer = CreateEvaluationFormSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get('status') == 'PUBLISHED':
            ensure_has_questions(any(s.get('questions') for s in request.data.get('sections') or []))
        form = serializer.save(created_by=request.user)

        # Re-fetch with prefetches for detailed response
        detailed_form = EvaluationForm.objects.select_related(
            'evaluation_type',
            'default_scale'
        ).prefetch_related(
            'sections__questions__options',
            'sections__questions__scale__levels',
            'sections__questions__competency'
        ).get(pk=form.id)

        return Response(EvaluationFormDetailSerializer(detailed_form).data, status=status.HTTP_201_CREATED)

class EvaluationFormDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationFormDetailSerializer})
    def get(self, request, pk):
        try:
            form = EvaluationForm.objects.select_related(
                'evaluation_type',
                'default_scale'
            ).prefetch_related(
                'sections__questions__options',
                'sections__questions__scale__levels',
                'sections__questions__competency'
            ).get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Evaluation form not found")

        if not (is_admin(request.user) or form.created_by_id == request.user.id or form.status == 'PUBLISHED'):
            raise PermissionDenied("You do not have permission to view this form")

        serializer = EvaluationFormDetailSerializer(form)
        return Response(serializer.data)

    def put(self, request, pk):
        try:
            form = EvaluationForm.objects.get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Evaluation form not found")
        if not (is_admin(request.user) or form.created_by_id == request.user.id):
            raise PermissionDenied("Only administrators or the creator can edit this form")

        serializer = CreateEvaluationFormSerializer(form, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get('status') == 'PUBLISHED' and form.status != 'PUBLISHED':
            ensure_has_questions(FormQuestion.objects.filter(section__form=form).exists())
        updated_form = serializer.save()

        # Update published_at timestamp if status toggled
        if 'status' in request.data:
            if request.data['status'] == 'PUBLISHED' and not updated_form.published_at:
                updated_form.published_at = timezone.now()
                updated_form.save(update_fields=['published_at'])
            elif request.data['status'] == 'DRAFT' and updated_form.published_at:
                updated_form.published_at = None
                updated_form.save(update_fields=['published_at'])

        detailed_form = EvaluationForm.objects.select_related(
            'evaluation_type',
            'default_scale'
        ).prefetch_related(
            'sections__questions__options',
            'sections__questions__scale__levels',
            'sections__questions__competency'
        ).get(pk=form.id)
        return Response(EvaluationFormDetailSerializer(detailed_form).data)

    def patch(self, request, pk):
        return self.put(request, pk)

    def delete(self, request, pk):
        try:
            form = EvaluationForm.objects.get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Evaluation form not found")
        if not (is_admin(request.user) or form.created_by_id == request.user.id):
            raise PermissionDenied("Only administrators or the creator can delete this form")

        ensure_unused("This form", CycleForm.objects.filter(form=form),
                      EvaluationAssignment.objects.filter(form=form))
        form.delete()
        return Response({"success": True, "message": "Evaluation form deleted successfully"})

class FormAddSectionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            form = EvaluationForm.objects.get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Form not found")

        if not (is_admin(request.user) or form.created_by_id == request.user.id):
            raise PermissionDenied("Only administrators or the creator can modify form sections")
        ensure_not_published(form)

        serializer = CreateSectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        section = serializer.save(form=form)
        return Response({
            "success": True,
            "id": section.id,
            "section_id": section.id,
            "title": section.title
        }, status=status.HTTP_201_CREATED)

class FormSectionDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):
        try:
            section = FormSection.objects.select_related('form').get(pk=pk)
        except FormSection.DoesNotExist:
            raise NotFound("Section not found")
        if not (is_admin(request.user) or section.form.created_by_id == request.user.id):
            raise PermissionDenied("Only administrators or the creator can delete form sections")
        ensure_not_published(section.form)
        ensure_unused("This section", EvaluationAnswer.objects.filter(question__section=section),
                      EvaluationSectionScore.objects.filter(section=section))
        section.delete()
        return Response({"success": True, "message": "Section deleted successfully"})

class FormAddQuestionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            section = FormSection.objects.select_related('form').get(pk=pk)
        except FormSection.DoesNotExist:
            raise NotFound("Section not found")

        if not (is_admin(request.user) or section.form.created_by_id == request.user.id):
            raise PermissionDenied("Only administrators or the creator can modify form questions")
        ensure_not_published(section.form)

        serializer = CreateQuestionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        question = serializer.save(section=section)
        return Response(FormQuestionSerializer(question).data, status=status.HTTP_201_CREATED)

class FormQuestionDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):
        try:
            question = FormQuestion.objects.select_related('section__form').get(pk=pk)
        except FormQuestion.DoesNotExist:
            raise NotFound("Question not found")
        if not (is_admin(request.user) or question.section.form.created_by_id == request.user.id):
            raise PermissionDenied("Only administrators or the creator can delete questions")
        ensure_not_published(question.section.form)
        ensure_unused("This question", EvaluationAnswer.objects.filter(question=question))
        question.delete()
        return Response({"success": True, "message": "Question deleted successfully"})

class CompetencyListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    queryset = Competency.objects.filter(is_active=True).order_by('category', 'name')
    serializer_class = CompetencySerializer
    pagination_class = None

class RatingScaleListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    queryset = RatingScale.objects.prefetch_related('levels').order_by('id')
    serializer_class = RatingScaleSerializer
    pagination_class = None

NOT_ACCEPTING = "This form is not published, so it does not accept answers."

class PublicFormDetailView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: EvaluationFormDetailSerializer})
    def get(self, request, pk):
        try:
            form = EvaluationForm.objects.select_related(
                'evaluation_type',
                'default_scale'
            ).prefetch_related(
                'sections__questions__options',
                'sections__questions__scale__levels',
                'sections__questions__competency'
            ).get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Evaluation form not found")

        # The link works only while the form is published; its owner and HR can still preview it
        if form.status != 'PUBLISHED' and not (
            request.user.is_authenticated
            and (is_admin(request.user) or form.created_by_id == request.user.id)
        ):
            raise PermissionDenied(NOT_ACCEPTING)

        data = EvaluationFormDetailSerializer(form).data

        # Provide respondent authentication status
        if request.user and request.user.is_authenticated:
            data['respondent_info'] = {
                'is_authenticated': True,
                'id': request.user.id,
                'username': request.user.username,
                'name': request.user.get_full_name() or request.user.username,
                'email': request.user.email,
                'role': getattr(request.user, 'role', 'USER'),
            }
        else:
            data['respondent_info'] = {
                'is_authenticated': False,
            }

        return Response(data)

class PublicFormSubmitView(APIView):
    permission_classes = [AllowAny]

    def post(self, request, pk):
        try:
            form = EvaluationForm.objects.select_related('created_by').get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Evaluation form not found")

        if form.status != 'PUBLISHED':
            raise PermissionDenied(NOT_ACCEPTING)

        req_data = request.data
        answers_serializer = EvaluationSaveAnswersSerializer(data={'answers': req_data.get('answers') or []})
        answers_serializer.is_valid(raise_exception=True)
        answers_list = answers_serializer.validated_data['answers']
        validate_answers(form, answers_list)
        guest_name = (req_data.get('guest_name') or '').strip()
        guest_email = (req_data.get('guest_email') or '').strip().lower()
        overall_comment = req_data.get('overall_comment') or ''
        strengths = req_data.get('strengths') or ''
        improvements = req_data.get('improvements') or ''

        # Public responses go to the form's own survey cycle, never into a review cycle
        # that happens to use the same form.
        now = timezone.now()
        cycle, _ = EvaluationCycle.objects.get_or_create(
            code=survey_cycle_code(form.id),
            defaults={
                'name': f"{form.name} ({form.code})" if form.code else form.name,
                'evaluation_type': form.evaluation_type or EvaluationType.objects.first(),
                'start_date': now.date(),
                'end_date': now.date() + timezone.timedelta(days=365),
                'status': 'OPEN',
                'created_by': form.created_by or User.objects.filter(is_superuser=True).first(),
            }
        )
        CycleForm.objects.get_or_create(
            cycle=cycle,
            form=form,
            defaults={'relationship_type': 'EXTERNAL', 'weight_in_final': 100.00}
        )

        # Determine Evaluatee
        evaluatee = form.created_by
        if not evaluatee:
            evaluatee = User.objects.filter(is_superuser=True).first() or User.objects.first()

        now = timezone.now()
        due_date = getattr(cycle, 'evaluator_deadline', None) or (now.date() + timezone.timedelta(days=30))

        with transaction.atomic():
            # Who answers: a signed-in person answers as themselves, once; a guest gets a
            # throwaway EXTERNAL account so that each guest answer stays separate.
            if request.user and request.user.is_authenticated:
                if request.user.id == evaluatee.id:
                    raise ValidationError("You cannot answer your own survey.")
                if EvaluationAssignment.objects.filter(
                    cycle=cycle, evaluatee=evaluatee, evaluator=request.user
                ).exists():
                    raise ValidationError("You have already answered this survey.")
                evaluator = request.user
                rel_type = RelationshipType.PEER
                display_evaluator_name = request.user.get_full_name() or request.user.username
            else:
                uname = f"guest_{uuid.uuid4().hex[:10]}"
                # Use standard plus-tagging to ensure unique email for Oracle UQ_USERS_EMAIL constraint
                if guest_email and "@" in guest_email:
                    email_prefix, email_domain = guest_email.split("@", 1)
                    email = f"{email_prefix}+{uuid.uuid4().hex[:6]}@{email_domain}"
                else:
                    email = f"{uname}@guest.eval"
                first_name = guest_name.split()[0] if guest_name else "Guest"
                last_name = " ".join(guest_name.split()[1:]) if (guest_name and len(guest_name.split()) > 1) else "Respondent"
                evaluator = User.objects.create_user(
                    username=uname,
                    email=email,
                    password=f"GuestPass_{uuid.uuid4().hex[:12]}!",
                    user_type='EXTERNAL',
                    first_name=first_name,
                    last_name=last_name,
                )
                rel_type = RelationshipType.EXTERNAL
                display_evaluator_name = guest_name or "Guest Respondent"

            # Create distinct assignment specifically linked to this form
            assignment = EvaluationAssignment.objects.create(
                cycle=cycle,
                evaluatee=evaluatee,
                evaluator=evaluator,
                relationship_type=rel_type,
                form=form,
                status=AssignmentStatus.PENDING,
                assignment_source='MANUAL',
                due_date=due_date,
            )

            # Create Evaluation header
            evaluation = Evaluation.objects.create(
                assignment=assignment,
                status=EvaluationStatus.DRAFT,
                started_at=now,
                overall_comment=overall_comment or None,
                strengths=strengths or None,
                improvements=improvements or None,
                ip_address=request.META.get('REMOTE_ADDR'),
            )

            # Save Answers
            for ans in answers_list:
                q_id = ans.get('question_id')
                if not q_id:
                    continue
                for row in answer_rows(ans, now):
                    EvaluationAnswer.objects.create(evaluation=evaluation, question_id=q_id, **row)

            # Execute PL/SQL submission logic
            OracleEvaluationProcs.submit_evaluation(evaluation.id)
            evaluation.refresh_from_db()

            # Real-time synchronization of evaluation results
            if evaluatee:
                from apps.results.services import sync_survey_results
                sync_survey_results(evaluatee)

        return Response({
            "success": True,
            "message": "Evaluation form successfully submitted! Thank you for your feedback.",
            "evaluation_id": evaluation.id,
            "overall_score": float(evaluation.overall_score) if evaluation.overall_score is not None else None,
            "status": evaluation.status,
            "evaluator_name": display_evaluator_name,
        }, status=status.HTTP_201_CREATED)
