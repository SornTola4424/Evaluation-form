from django.utils import timezone
from django.db import IntegrityError, transaction
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, NotFound, ValidationError
from drf_spectacular.utils import extend_schema

from .models import (
    EvaluationAssignment,
    Evaluation,
    EvaluationAnswer,
    EvaluationComment,
    AssignmentStatus,
    EvaluationStatus
)
from apps.cycles.models import SURVEY_CYCLE_PREFIX, is_survey_cycle
from .services.anonymity import is_identity_hidden
from .serializers import (
    EvaluationAssignmentListSerializer,
    EvaluationDetailSerializer,
    EvaluationSaveAnswersSerializer
)
from .services.oracle_procs import OracleEvaluationProcs
from .services.validation import ensure_cycle_accepts_answers, validate_answers
from .services.answers import answer_rows

from apps.organization.models import UserOrgMembership
from apps.common.permissions import is_university_admin, is_university_teacher
from apps.audit.services import log_action
from django.db import models


def ensure_evaluation(asg, started=False):
    """The assignment's evaluation, created on first use.

    Two requests can arrive together (the dashboard and the list page both load the
    list), so when the other one has just made it, the unique key on ASSIGNMENT_ID
    refuses the second insert: take the row it made instead of failing.
    """
    try:
        with transaction.atomic():
            return Evaluation.objects.create(
                assignment=asg, status=EvaluationStatus.DRAFT,
                started_at=timezone.now() if started else None,
            )
    except IntegrityError:
        return Evaluation.objects.get(assignment=asg)


def save_answers(evaluation, answers, now):
    for item in answers:
        # Replace the question's rows: a multiple-choice answer may have gained or lost options.
        EvaluationAnswer.objects.filter(evaluation=evaluation, question_id=item['question_id']).delete()
        EvaluationAnswer.objects.bulk_create([
            EvaluationAnswer(evaluation=evaluation, question_id=item['question_id'], **row)
            for row in answer_rows(item, now)
        ])
    return len(answers)


class TeamEvaluationsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationAssignmentListSerializer(many=True)})
    def get(self, request):
        user = request.user
        if is_university_admin(user):
            # HR follows everyone; answers to public surveys are on the reports page
            qs = EvaluationAssignment.objects.exclude(cycle__code__startswith=SURVEY_CYCLE_PREFIX)
        elif is_university_teacher(user):
            # Teacher sees only their own students' evaluations
            subordinate_ids = list(UserOrgMembership.objects.filter(manager=user).values_list('user_id', flat=True))
            qs = EvaluationAssignment.objects.filter(
                models.Q(evaluatee__teacher=user) | models.Q(evaluatee_id__in=subordinate_ids)
            ).distinct()
        else:
            subordinate_ids = list(UserOrgMembership.objects.filter(manager=user).values_list('user_id', flat=True))
            qs = EvaluationAssignment.objects.filter(
                models.Q(evaluator=user) | models.Q(evaluatee_id__in=subordinate_ids)
            )

        cycle_id = request.query_params.get('cycle_id')
        if cycle_id:
            qs = qs.filter(cycle_id=cycle_id)

        status_param = request.query_params.get('status')
        if status_param:
            qs = qs.filter(status=status_param)

        qs = qs.select_related(
            'cycle', 'form', 'evaluatee', 'evaluator', 'evaluation'
        ).prefetch_related(
            'evaluatee__memberships__org_unit'
        ).order_by('-due_date', '-id')

        serializer = EvaluationAssignmentListSerializer(qs, many=True, context={'request': request})
        return Response(serializer.data)


class MyEvaluationsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationAssignmentListSerializer(many=True)})
    def get(self, request):
        qs = EvaluationAssignment.objects.filter(
            models.Q(evaluator=request.user) |
            (
                # Responses to the surveys this user shares by link
                models.Q(form__created_by=request.user, cycle__code__startswith=SURVEY_CYCLE_PREFIX) &
                (models.Q(status=AssignmentStatus.SUBMITTED) | models.Q(evaluation__status=EvaluationStatus.SUBMITTED))
            )
        ).distinct()
        cycle_id = request.query_params.get('cycle_id')
        if cycle_id:
            qs = qs.filter(cycle_id=cycle_id)

        status_param = request.query_params.get('status')
        if status_param:
            qs = qs.filter(status=status_param)

        qs = qs.select_related(
            'cycle', 'form', 'evaluatee', 'evaluator', 'evaluation'
        ).prefetch_related(
            'evaluatee__memberships__org_unit'
        ).order_by('-due_date', '-id')

        asgs = list(qs)
        needed = [asg for asg in asgs if not hasattr(asg, 'evaluation') or getattr(asg, 'evaluation', None) is None]
        if needed:
            for asg in needed:
                ensure_evaluation(asg)
            asgs = list(qs.all())

        serializer = EvaluationAssignmentListSerializer(asgs, many=True)
        return Response(serializer.data)


class EvaluationDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationDetailSerializer})
    def get(self, request, pk):
        base_qs = Evaluation.objects.select_related(
            'assignment__cycle',
            'assignment__form',
            'assignment__evaluatee',
            'assignment__evaluator'
        ).prefetch_related(
            'assignment__evaluatee__memberships__org_unit',
            'assignment__form__sections__questions__scale__levels',
            'assignment__form__sections__questions__options',
            'assignment__form__sections__questions__competency',
            'answers'
        )
        evaluation = base_qs.filter(pk=pk).first() or base_qs.filter(assignment_id=pk).first()

        if not evaluation:
            asg = EvaluationAssignment.objects.select_related('cycle', 'form', 'evaluatee', 'evaluator').filter(pk=pk).first()
            if not asg:
                raise NotFound("Evaluation not found")
            
            if is_identity_hidden(request.user, asg):
                raise PermissionDenied("Peer and subordinate evaluations are anonymous")
            is_subordinate = UserOrgMembership.objects.filter(manager=request.user, user_id=asg.evaluatee_id).exists()
            if (asg.evaluator_id != request.user.id and 
                not is_subordinate and 
                not request.user.is_staff and 
                not request.user.is_superuser):
                raise PermissionDenied("You do not have permission to view this evaluation")

            evaluation = ensure_evaluation(asg, started=True)
            evaluation = Evaluation.objects.select_related(
                'assignment__cycle',
                'assignment__form',
                'assignment__evaluatee',
                'assignment__evaluator'
            ).prefetch_related(
                'assignment__evaluatee__memberships__org_unit',
                'assignment__form__sections__questions__scale__levels',
                'assignment__form__sections__questions__options',
                'assignment__form__sections__questions__competency',
                'answers'
            ).get(pk=evaluation.pk)

        # Permission check: evaluator, form creator (for submitted responses), evaluatee's manager, staff, or superuser
        asg = evaluation.assignment
        is_subordinate = UserOrgMembership.objects.filter(manager=request.user, user_id=asg.evaluatee_id).exists()
        is_form_owner_submitted = (
            asg.form.created_by_id == request.user.id and is_survey_cycle(asg.cycle) and
            (asg.status == AssignmentStatus.SUBMITTED or evaluation.status == EvaluationStatus.SUBMITTED)
        )
        if is_identity_hidden(request.user, asg):
            raise PermissionDenied("Peer and subordinate evaluations are anonymous")
        is_teacher_viewing_student = is_university_teacher(request.user) and (
            asg.evaluatee.teacher_id == request.user.id or is_subordinate
        )
        if (asg.evaluator_id != request.user.id and 
            not is_form_owner_submitted and
            not is_teacher_viewing_student and
            not is_subordinate and 
            not is_university_admin(request.user)):
            raise PermissionDenied("You do not have permission to view this evaluation")

        serializer = EvaluationDetailSerializer(evaluation)
        return Response(serializer.data)


class EvaluationRequestRevisionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            evaluation = Evaluation.objects.select_related(
                'assignment__evaluatee', 'assignment__evaluator', 'assignment__cycle'
            ).get(pk=pk)
        except Evaluation.DoesNotExist:
            raise NotFound("Evaluation not found")

        asg = evaluation.assignment
        is_manager = UserOrgMembership.objects.filter(manager=request.user, user_id=asg.evaluatee_id).exists()
        if is_identity_hidden(request.user, asg):
            raise PermissionDenied("Peer and subordinate evaluations are anonymous")
        if not (is_manager or is_university_admin(request.user)):
            raise PermissionDenied("Only the manager or administrator can request revisions")

        if evaluation.status != EvaluationStatus.SUBMITTED:
            return Response(
                {"detail": "Only submitted evaluations can be returned for revision."},
                status=status.HTTP_400_BAD_REQUEST
            )

        reason = request.data.get('reason', '').strip()
        if len(reason) < 5:
            return Response(
                {"detail": "Please provide a valid feedback reason (minimum 5 characters)."},
                status=status.HTTP_400_BAD_REQUEST
            )

        now = timezone.now()
        with transaction.atomic():
            evaluation.status = 'RETURNED'
            evaluation.updated_at = now
            evaluation.save(update_fields=['status', 'updated_at'])

            asg.status = AssignmentStatus.IN_PROGRESS
            asg.updated_at = now
            asg.save(update_fields=['status', 'updated_at'])

            # Kept apart from the evaluator's own text, which the employee will read
            EvaluationComment.objects.create(evaluation=evaluation, author=request.user, body=reason)
            log_action(request, 'REQUEST_REVISION', 'EVALUATION', evaluation.id, reason=reason)

            # Log / notify evaluator
            try:
                from apps.notifications.models import Notification
                Notification.objects.create(
                    user=asg.evaluator,
                    template_code='REVISION_REQUESTED',
                    channel='IN_APP',
                    title=f"Revision requested for {asg.evaluatee.get_full_name() or asg.evaluatee.username}",
                    message=reason,
                    link_url=f"/my-evaluations/{evaluation.id}",
                    entity_type='EVALUATION',
                    entity_id=evaluation.id,
                    status='SENT'
                )
            except Exception:
                pass

        return Response({
            "success": True,
            "message": "Evaluation returned for revision successfully",
            "evaluation_id": evaluation.id,
            "status": evaluation.status
        })


class EvaluationSaveAnswersView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=EvaluationSaveAnswersSerializer, responses={200: EvaluationSaveAnswersSerializer})
    def put(self, request, pk):
        save_qs = Evaluation.objects.select_related('assignment__cycle', 'assignment__form__default_scale')
        evaluation = save_qs.filter(pk=pk).first() or save_qs.filter(assignment_id=pk).first()

        if not evaluation:
            asg = EvaluationAssignment.objects.filter(pk=pk).first()
            if asg:
                evaluation = ensure_evaluation(asg, started=True)
            else:
                raise NotFound("Evaluation not found")

        asg = evaluation.assignment
        if asg.evaluator_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("You do not have permission to edit this evaluation")

        if evaluation.status not in (EvaluationStatus.DRAFT, 'RETURNED'):
            return Response(
                {"detail": "Evaluation is locked or already submitted."},
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer = EvaluationSaveAnswersSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        ensure_cycle_accepts_answers(asg.cycle)
        validate_answers(asg.form, data.get('answers', []))

        now = timezone.now()
        with transaction.atomic():
            # Update Evaluation header fields
            if evaluation.started_at is None:
                evaluation.started_at = now

            if 'overall_comment' in data:
                evaluation.overall_comment = data['overall_comment']
            if 'strengths' in data:
                evaluation.strengths = data['strengths']
            if 'improvements' in data:
                evaluation.improvements = data['improvements']

            evaluation.updated_at = now
            evaluation.save()

            if asg.status == AssignmentStatus.PENDING:
                asg.status = AssignmentStatus.IN_PROGRESS
                asg.updated_at = now
                asg.save(update_fields=['status', 'updated_at'])

            saved_count = save_answers(evaluation, data.get('answers', []), now)

        return Response({
            "success": True,
            "message": "Answers saved successfully",
            "saved_count": saved_count,
            "updated_at": now.isoformat(),
        })


class EvaluationSubmitView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=EvaluationSaveAnswersSerializer, responses={200: EvaluationDetailSerializer})
    def post(self, request, pk):
        save_qs = Evaluation.objects.select_related('assignment__cycle', 'assignment__form__default_scale')
        evaluation = save_qs.filter(pk=pk).first() or save_qs.filter(assignment_id=pk).first()

        if not evaluation:
            asg = EvaluationAssignment.objects.filter(pk=pk).first()
            if asg:
                evaluation = ensure_evaluation(asg, started=True)
            else:
                raise NotFound("Evaluation not found")

        asg = evaluation.assignment
        if asg.evaluator_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("You do not have permission to submit this evaluation")

        if evaluation.status not in (EvaluationStatus.DRAFT, 'RETURNED'):
            return Response(
                {"detail": "Evaluation is already submitted or locked."},
                status=status.HTTP_400_BAD_REQUEST
            )

        ensure_cycle_accepts_answers(asg.cycle)
        save_serializer = EvaluationSaveAnswersSerializer(data=request.data)
        save_serializer.is_valid(raise_exception=True)
        save_data = save_serializer.validated_data
        validate_answers(asg.form, save_data['answers'])

        now = timezone.now()
        with transaction.atomic():
            for field in ('overall_comment', 'strengths', 'improvements'):
                if field in save_data:
                    setattr(evaluation, field, save_data[field])
            evaluation.updated_at = now
            evaluation.save()
            save_answers(evaluation, save_data['answers'], now)

        # Outside the block above: if Oracle rejects the submission because a required
        # answer is missing, the answers given so far stay saved as a draft.
        OracleEvaluationProcs.submit_evaluation(evaluation_id=evaluation.id)

        # Refresh evaluation status
        evaluation.refresh_from_db()

        return Response({
            "success": True,
            "message": "Evaluation submitted successfully",
            "evaluation_id": evaluation.id,
            "status": evaluation.status,
            "overall_score": evaluation.overall_score,
            "submitted_at": evaluation.submitted_at,
        })
