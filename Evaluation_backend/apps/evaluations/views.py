from django.utils import timezone
from django.db import transaction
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
    AssignmentStatus,
    EvaluationStatus
)
from .serializers import (
    EvaluationAssignmentListSerializer,
    EvaluationDetailSerializer,
    EvaluationSaveAnswersSerializer
)
from .services.oracle_procs import OracleEvaluationProcs

from apps.organization.models import UserOrgMembership
from apps.common.permissions import is_university_admin, is_university_teacher
from django.db import models

class TeamEvaluationsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationAssignmentListSerializer(many=True)})
    def get(self, request):
        user = request.user
        if is_university_admin(user):
            # Admin sees all Teacher evaluations
            qs = EvaluationAssignment.objects.filter(evaluatee__user_type='TEACHER')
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

        serializer = EvaluationAssignmentListSerializer(qs, many=True)
        return Response(serializer.data)


class MyEvaluationsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationAssignmentListSerializer(many=True)})
    def get(self, request):
        qs = EvaluationAssignment.objects.filter(
            models.Q(evaluator=request.user) |
            (
                models.Q(form__created_by=request.user) &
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
            with transaction.atomic():
                for asg in needed:
                    Evaluation.objects.create(
                        assignment=asg,
                        status=EvaluationStatus.DRAFT,
                    )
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
            
            is_subordinate = UserOrgMembership.objects.filter(manager=request.user, user_id=asg.evaluatee_id).exists()
            if (asg.evaluator_id != request.user.id and 
                not is_subordinate and 
                not request.user.is_staff and 
                not request.user.is_superuser):
                raise PermissionDenied("You do not have permission to view this evaluation")

            evaluation = Evaluation.objects.create(
                assignment=asg,
                status=EvaluationStatus.DRAFT,
                started_at=timezone.now()
            )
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
            asg.form.created_by_id == request.user.id and
            (asg.status == AssignmentStatus.SUBMITTED or evaluation.status == EvaluationStatus.SUBMITTED)
        )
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
            evaluation = Evaluation.objects.select_related('assignment__evaluatee', 'assignment__evaluator').get(pk=pk)
        except Evaluation.DoesNotExist:
            raise NotFound("Evaluation not found")

        asg = evaluation.assignment
        is_manager = UserOrgMembership.objects.filter(manager=request.user, user_id=asg.evaluatee_id).exists()
        if not (is_manager or request.user.is_staff or request.user.is_superuser):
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
            evaluation.improvements = f"[Revision Requested by {request.user.get_full_name() or request.user.username}]: {reason}"
            evaluation.updated_at = now
            evaluation.save(update_fields=['status', 'improvements', 'updated_at'])

            asg.status = AssignmentStatus.IN_PROGRESS
            asg.updated_at = now
            asg.save(update_fields=['status', 'updated_at'])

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
        save_qs = Evaluation.objects.select_related('assignment')
        evaluation = save_qs.filter(pk=pk).first() or save_qs.filter(assignment_id=pk).first()

        if not evaluation:
            asg = EvaluationAssignment.objects.filter(pk=pk).first()
            if asg:
                evaluation = Evaluation.objects.create(
                    assignment=asg,
                    status=EvaluationStatus.DRAFT,
                    started_at=timezone.now()
                )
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

            # Upsert answers
            saved_count = 0
            for item in data.get('answers', []):
                q_id = item['question_id']
                ans, created = EvaluationAnswer.objects.get_or_create(
                    evaluation=evaluation,
                    question_id=q_id,
                    defaults={
                        'rating_value': item.get('rating_value'),
                        'option_id': item.get('option_id'),
                        'text_value': item.get('text_value'),
                        'comment_text': item.get('comment_text'),
                        'is_not_applicable': item.get('is_not_applicable', False),
                        'answered_at': now,
                    }
                )
                if not created:
                    ans.rating_value = item.get('rating_value')
                    ans.option_id = item.get('option_id')
                    ans.text_value = item.get('text_value')
                    ans.comment_text = item.get('comment_text')
                    ans.is_not_applicable = item.get('is_not_applicable', False)
                    ans.answered_at = now
                    ans.save()
                saved_count += 1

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
        save_qs = Evaluation.objects.select_related('assignment')
        evaluation = save_qs.filter(pk=pk).first() or save_qs.filter(assignment_id=pk).first()

        if not evaluation:
            asg = EvaluationAssignment.objects.filter(pk=pk).first()
            if asg:
                evaluation = Evaluation.objects.create(
                    assignment=asg,
                    status=EvaluationStatus.DRAFT,
                    started_at=timezone.now()
                )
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

        # First save any pending answers if provided in request body
        if 'answers' in request.data:
            save_serializer = EvaluationSaveAnswersSerializer(data=request.data)
            if save_serializer.is_valid():
                save_data = save_serializer.validated_data
                now = timezone.now()
                with transaction.atomic():
                    if 'overall_comment' in save_data:
                        evaluation.overall_comment = save_data['overall_comment']
                    if 'strengths' in save_data:
                        evaluation.strengths = save_data['strengths']
                    if 'improvements' in save_data:
                        evaluation.improvements = save_data['improvements']
                    evaluation.save()

                    for item in save_data.get('answers', []):
                        EvaluationAnswer.objects.update_or_create(
                            evaluation=evaluation,
                            question_id=item['question_id'],
                            defaults={
                                'rating_value': item.get('rating_value'),
                                'option_id': item.get('option_id'),
                                'text_value': item.get('text_value'),
                                'comment_text': item.get('comment_text'),
                                'is_not_applicable': item.get('is_not_applicable', False),
                                'answered_at': now,
                            }
                        )

        # Call Oracle stored procedure
        OracleEvaluationProcs.submit_evaluation(evaluation_id=evaluation.id)

        # Refresh evaluation status
        evaluation.refresh_from_db()

        # Real-time synchronization of evaluation results
        if asg.evaluatee:
            from apps.results.services import sync_user_evaluation_results
            sync_user_evaluation_results(asg.evaluatee)

        return Response({
            "success": True,
            "message": "Evaluation submitted successfully",
            "evaluation_id": evaluation.id,
            "status": evaluation.status,
            "overall_score": evaluation.overall_score,
            "submitted_at": evaluation.submitted_at,
        })
