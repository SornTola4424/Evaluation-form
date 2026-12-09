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
from apps.accounts.models import User
from apps.cycles.models import EvaluationCycle, CycleForm, RelationshipType
from apps.evaluations.models import (
    EvaluationAssignment,
    Evaluation,
    EvaluationAnswer,
    AssignmentStatus,
    EvaluationStatus
)
from apps.evaluations.services.oracle_procs import OracleEvaluationProcs

def is_admin(user):
    if user.is_staff or user.is_superuser:
        return True
    if hasattr(user, 'has_any_role') and user.has_any_role(['SUPER_ADMIN', 'HR_ADMIN']):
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

        # Allow open responses unless form is ARCHIVED
        if form.status == 'ARCHIVED' and not (request.user.is_authenticated and is_admin(request.user)):
            raise PermissionDenied("This evaluation form is archived and no longer accepting responses.")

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

        # Allow open responses unless form is ARCHIVED
        if form.status == 'ARCHIVED' and not (request.user.is_authenticated and is_admin(request.user)):
            raise PermissionDenied("This evaluation form is archived and no longer accepting responses.")

        req_data = request.data
        answers_list = req_data.get('answers', [])
        guest_name = (req_data.get('guest_name') or '').strip()
        guest_email = (req_data.get('guest_email') or '').strip().lower()
        overall_comment = req_data.get('overall_comment') or ''
        strengths = req_data.get('strengths') or ''
        improvements = req_data.get('improvements') or ''

        # Determine Cycle: ensure each form has its own dedicated review cycle so results don't mix!
        cycle_form = CycleForm.objects.filter(form=form).select_related('cycle').first()
        if cycle_form:
            cycle = cycle_form.cycle
        else:
            eval_type = form.evaluation_type or EvaluationType.objects.first()
            now = timezone.now()
            cycle_code = f"CYC-FORM-{form.id}"
            cycle_name = f"{form.name} ({form.code})" if form.code else form.name
            admin_user = form.created_by or User.objects.filter(is_superuser=True).first() or User.objects.first()
            cycle, _ = EvaluationCycle.objects.get_or_create(
                code=cycle_code,
                defaults={
                    'name': cycle_name,
                    'evaluation_type': eval_type,
                    'start_date': now.date(),
                    'end_date': now.date() + timezone.timedelta(days=365),
                    'status': 'OPEN',
                    'created_by': admin_user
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
            # Determine Evaluator (Authenticated User or Guest)
            # Create a dedicated respondent evaluator record for each submission to ensure
            # separate assignments, prevent constraint conflicts, and link directly to this form.
            if request.user and request.user.is_authenticated:
                uname = f"{request.user.username}_{uuid.uuid4().hex[:8]}"
                email = f"{request.user.username}.sub.{uuid.uuid4().hex[:6]}@eval.local"
                evaluator = User.objects.create_user(
                    username=uname,
                    email=email,
                    password=f"UserPass_{uuid.uuid4().hex[:12]}!",
                    user_type=request.user.user_type,
                    first_name=request.user.first_name or request.user.username,
                    last_name=request.user.last_name or "",
                )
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
                text_val = ans.get('text_value')
                if text_val is not None and not str(text_val).strip():
                    text_val = None

                EvaluationAnswer.objects.create(
                    evaluation=evaluation,
                    question_id=q_id,
                    rating_value=ans.get('rating_value'),
                    option_id=ans.get('option_id'),
                    text_value=text_val,
                    number_value=ans.get('number_value'),
                    bool_value=ans.get('bool_value'),
                    date_value=ans.get('date_value'),
                    comment_text=ans.get('comment_text') or None,
                    is_not_applicable=bool(ans.get('is_not_applicable', False)),
                    answered_at=now,
                )

            # Execute PL/SQL submission logic
            OracleEvaluationProcs.submit_evaluation(evaluation.id)
            evaluation.refresh_from_db()

            # Real-time synchronization of evaluation results
            if evaluatee:
                from apps.results.services import sync_user_evaluation_results
                sync_user_evaluation_results(evaluatee)

        return Response({
            "success": True,
            "message": "Evaluation form successfully submitted! Thank you for your feedback.",
            "evaluation_id": evaluation.id,
            "overall_score": float(evaluation.overall_score) if evaluation.overall_score is not None else None,
            "status": evaluation.status,
            "evaluator_name": display_evaluator_name,
        }, status=status.HTTP_201_CREATED)
