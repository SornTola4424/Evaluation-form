from django.utils import timezone
from django.db import transaction
from django.db.models import Q
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, NotFound, ValidationError
from drf_spectacular.utils import extend_schema

from .models import (
    EvaluationResult,
    CompetencyResult,
    CalibrationSession,
    CalibrationAdjustment,
    Appeal,
    ResultStatus
)
from apps.audit.services import log_action
from apps.cycles.models import SURVEY_CYCLE_PREFIX, EvaluationCycle, EvaluationType
from apps.organization.models import OrgUnit, Position, UserOrgMembership
from apps.forms.models import EvaluationForm, RatingScale, Competency
from apps.evaluations.models import EvaluationAssignment, Evaluation, AssignmentStatus, EvaluationStatus
from apps.accounts.models import User
from apps.notifications.models import Notification
from .serializers import (
    EvaluationResultListSerializer,
    EvaluationResultDetailSerializer,
    CalibrationResultItemSerializer,
    CalibrationAdjustRequestSerializer,
    AppealCreateSerializer,
    AppealRejectSerializer,
    AcknowledgeRequestSerializer
)
from .services import needs_discussion, sync_survey_results, RELEASED_STATUSES
from apps.common.permissions import IsHRAdmin, is_university_admin, is_university_teacher, is_manager_of
from apps.evaluations.services.oracle_procs import OracleEvaluationProcs

class MyResultsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationResultListSerializer(many=True)})
    def get(self, request):
        sync_survey_results(request.user)

        # Scores stay hidden from the evaluatee until HR publishes them
        qs = EvaluationResult.objects.filter(evaluatee=request.user, status__in=RELEASED_STATUSES)
        cycle_id = request.query_params.get('cycle_id')
        if cycle_id:
            qs = qs.filter(cycle_id=cycle_id)

        qs = qs.select_related('cycle', 'evaluatee').order_by('-cycle__end_date', '-id')
        serializer = EvaluationResultListSerializer(qs, many=True)
        return Response(serializer.data)


class ResultDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationResultDetailSerializer})
    def get(self, request, pk):
        try:
            result = EvaluationResult.objects.select_related(
                'cycle',
                'evaluatee'
            ).prefetch_related(
                'competency_scores__competency',
                'appeals',
                'adjustments'
            ).get(pk=pk)
        except EvaluationResult.DoesNotExist:
            raise NotFound("Evaluation result not found")

        # Permission check: Evaluatee, Teacher viewing own Student result, or Admin
        if not is_university_admin(request.user):
            if result.evaluatee_id == request.user.id:
                if result.status not in RELEASED_STATUSES:
                    raise PermissionDenied("This result has not been published yet")
            elif not is_manager_of(request.user, result.evaluatee):
                raise PermissionDenied("You do not have permission to view this result")

        serializer = EvaluationResultDetailSerializer(result, context={'request': request})
        return Response(serializer.data)


class AcknowledgeResultView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=AcknowledgeRequestSerializer, responses={200: dict})
    def post(self, request, pk):
        try:
            result = EvaluationResult.objects.select_related('evaluatee', 'cycle').get(pk=pk)
        except EvaluationResult.DoesNotExist:
            raise NotFound("Result not found")

        if result.evaluatee_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("You can only acknowledge your own results")
        if result.status != ResultStatus.PUBLISHED:
            raise ValidationError("Only published results without an open appeal can be acknowledged")
        if result.acknowledged_at is not None:
            raise ValidationError("This result is already acknowledged")
        if needs_discussion(result):
            raise ValidationError("Your manager must first record the discussion about this result")

        serializer = AcknowledgeRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        comment = serializer.validated_data.get('comment')

        now = timezone.now()
        result.acknowledged_at = now
        if comment:
            # Keep the reviewers' summary; the employee's remark is added below it
            note = f"[Employee comment] {comment}"
            result.summary_comment = f"{result.summary_comment}\n\n{note}" if result.summary_comment else note
        result.updated_at = now
        result.save()

        return Response({
            "success": True,
            "message": "Result acknowledged successfully",
            "status": result.status,
            "acknowledged_at": now.isoformat(),
        })


class AppealResultView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=AppealCreateSerializer, responses={200: dict})
    def post(self, request, pk):
        try:
            result = EvaluationResult.objects.select_related('evaluatee', 'cycle').get(pk=pk)
        except EvaluationResult.DoesNotExist:
            raise NotFound("Result not found")

        if result.evaluatee_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("You can only appeal your own results")
        if result.status != ResultStatus.PUBLISHED:
            raise ValidationError("Only published results can be appealed")
        if result.acknowledged_at is not None:
            raise ValidationError("You have already accepted this result by acknowledging it")
        if result.cycle.status == 'CLOSED':
            raise ValidationError("This cycle is closed")

        if result.appeals.exists():
            return Response(
                {"detail": "An appeal has already been filed for this evaluation result."},
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer = AppealCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data['reason']

        now = timezone.now()
        with transaction.atomic():
            appeal = Appeal.objects.create(
                result=result,
                filed_by=request.user,
                reason=reason,
                status='OPEN',
                filed_at=now
            )
            result.status = 'DISPUTED'
            result.updated_at = now
            result.save()

            name = result.evaluatee.get_full_name() or result.evaluatee.username
            hr_users = User.objects.filter(is_active=True).filter(
                Q(is_staff=True) | Q(is_superuser=True)
                | Q(user_roles__role__code__in=['SUPER_ADMIN', 'HR_ADMIN', 'ADMIN'])
            ).values_list('id', flat=True)
            for user_id in set(hr_users):
                Notification.objects.create(
                    user_id=user_id,
                    template_code='APPEAL_FILED',
                    title=f"{name} appealed a result"[:200],
                    message=reason[:500],
                    link_url='/admin/calibration',
                    entity_type='RESULT',
                    entity_id=result.id,
                    status='SENT',
                )

        return Response({
            "success": True,
            "message": "Appeal submitted successfully and is pending review",
            "appeal_id": appeal.id,
            "status": appeal.status,
        })


class RejectAppealView(APIView):
    """HR keeps the published score and tells the employee why. (Accepting is a calibration.)"""
    permission_classes = [IsHRAdmin]

    @extend_schema(request=AppealRejectSerializer, responses={200: dict})
    def post(self, request, pk):
        serializer = AppealRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data['reason']

        with transaction.atomic():
            try:
                result = EvaluationResult.objects.select_for_update().get(pk=pk)
            except EvaluationResult.DoesNotExist:
                raise NotFound("Result not found")
            if result.evaluatee_id == request.user.id:
                raise PermissionDenied("You cannot decide your own appeal")
            closed = result.appeals.filter(status__in=['OPEN', 'UNDER_REVIEW']).update(
                status='REJECTED', resolution=reason, resolved_by=request.user, resolved_at=timezone.now()
            )
            if not closed:
                raise ValidationError("This result has no open appeal")
            result.status = ResultStatus.PUBLISHED
            result.updated_at = timezone.now()
            result.save(update_fields=['status', 'updated_at'])
            log_action(request, 'REJECT_APPEAL', 'RESULT', result.id, reason=reason)
            Notification.objects.create(
                user_id=result.evaluatee_id,
                template_code='APPEAL_REJECTED',
                title="Your appeal was not accepted",
                message=f"Your score stays {result.final_score}. Reason: {reason}"[:1000],
                link_url=f"/my-results/{result.id}",
                entity_type='RESULT',
                entity_id=result.id,
                status='SENT',
            )

        return Response({"success": True, "message": "Appeal rejected; the score is unchanged", "status": result.status})


class CalibrationResultsListView(APIView):
    permission_classes = [IsHRAdmin]

    @extend_schema(responses={200: dict})
    def get(self, request):
        qs = EvaluationResult.objects.select_related(
            'cycle',
            'evaluatee'
        ).prefetch_related(
            'adjustments__adjusted_by',
            'appeals',
            'evaluatee__memberships__org_unit',
            'evaluatee__memberships__position'
        )
        cycle_id = request.query_params.get('cycle_id')
        if cycle_id:
            qs = qs.filter(cycle_id=cycle_id)

        # Order by final_score descending
        qs = qs.order_by('-final_score', '-id')

        # Retrieve available sessions for cycles
        sessions = CalibrationSession.objects.select_related('cycle', 'org_unit', 'facilitator')
        if cycle_id:
            sessions = sessions.filter(cycle_id=cycle_id)

        sessions_data = [
            {
                "id": s.id,
                "name": s.name,
                "cycle_id": s.cycle_id,
                "cycle_name": s.cycle.name,
                "org_unit_name": s.org_unit.name if s.org_unit else "All Units",
                "facilitator_name": s.facilitator.get_full_name() or s.facilitator.username,
                "status": s.status,
            }
            for s in sessions
        ]

        # Cycles list for selector
        cycles = EvaluationCycle.objects.all().order_by('-start_date')
        cycles_data = [{"id": c.id, "name": c.name, "code": c.code, "status": c.status} for c in cycles]

        serializer = CalibrationResultItemSerializer(qs, many=True)
        return Response({
            "results": serializer.data,
            "sessions": sessions_data,
            "cycles": cycles_data,
        })


class ApplyCalibrationView(APIView):
    permission_classes = [IsHRAdmin]

    @extend_schema(request=CalibrationAdjustRequestSerializer, responses={200: dict})
    def post(self, request):
        serializer = CalibrationAdjustRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        result_id = data['result_id']
        new_score = data['new_score']
        reason = data['reason']

        try:
            result = EvaluationResult.objects.select_related('cycle').get(pk=result_id)
        except EvaluationResult.DoesNotExist:
            raise NotFound("Result not found")

        if result.status == ResultStatus.PUBLISHED:
            raise ValidationError("This result is already published. Scores can change only before publishing, or after the employee appeals.")
        is_appealed = result.status == 'DISPUTED'

        # Session check / auto-resolution
        session_id = data.get('session_id')
        session = None
        if session_id:
            session = CalibrationSession.objects.filter(pk=session_id, cycle=result.cycle).first()
        if not session:
            # Look for existing session in cycle or create one
            session = CalibrationSession.objects.filter(cycle=result.cycle).first()
            if not session:
                session = CalibrationSession.objects.create(
                    cycle=result.cycle,
                    name=f"Calibration Session - {result.cycle.name}",
                    facilitator=request.user,
                    status='IN_PROGRESS',
                    scheduled_at=timezone.now()
                )

        with transaction.atomic():
            # Call Oracle PL/SQL procedure SORNTOLA.pkg_evaluation.apply_calibration
            OracleEvaluationProcs.apply_calibration(
                session_id=session.id,
                result_id=result.id,
                new_score=float(new_score),
                reason=reason,
                user_id=request.user.id
            )
            result.refresh_from_db()
            log_action(
                request, 'ACCEPT_APPEAL' if is_appealed else 'ADJUST_SCORE', 'RESULT', result.id,
                new_score=float(new_score), reason=reason,
            )

            if is_appealed:
                # The employee has already seen this result: release the corrected
                # score at once and close the appeal in their favour.
                now = timezone.now()
                result.status = ResultStatus.PUBLISHED
                result.save(update_fields=['status'])
                result.appeals.filter(status__in=['OPEN', 'UNDER_REVIEW']).update(
                    status='UPHELD', resolution=reason, resolved_by=request.user, resolved_at=now
                )
                Notification.objects.create(
                    user=result.evaluatee,
                    title="Your appeal was upheld",
                    message=f'Your score for "{result.cycle.name}" was changed to {result.final_score}. Reason: {reason}',
                    link_url=f"/my-results/{result.id}",
                    entity_type='RESULT',
                    entity_id=result.id,
                    status='SENT',
                )

        return Response({
            "success": True,
            "message": "Calibration score applied successfully",
            "result_id": result.id,
            "calibrated_score": result.calibrated_score,
            "final_score": result.final_score,
            "final_grade": result.final_grade,
            "status": result.status,
        })


class TeamResultsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationResultListSerializer(many=True)})
    def get(self, request):
        user = request.user
        from django.db import models
        if is_university_admin(user):
            # HR follows everyone; survey results are on the reports page
            qs = EvaluationResult.objects.exclude(cycle__code__startswith=SURVEY_CYCLE_PREFIX)
        elif is_university_teacher(user):
            # Teacher sees only their own students' results
            subordinate_ids = list(UserOrgMembership.objects.filter(manager=user).values_list('user_id', flat=True))
            qs = EvaluationResult.objects.filter(
                models.Q(evaluatee__teacher=user) | models.Q(evaluatee_id__in=subordinate_ids)
            ).distinct()
        else:
            subordinate_ids = list(UserOrgMembership.objects.filter(manager=user).values_list('user_id', flat=True))
            qs = EvaluationResult.objects.filter(
                models.Q(evaluatee_id__in=subordinate_ids) |
                models.Q(evaluatee=user, status__in=RELEASED_STATUSES)
            )

        cycle_id = request.query_params.get('cycle_id')
        if cycle_id:
            qs = qs.filter(cycle_id=cycle_id)

        qs = qs.select_related('cycle', 'evaluatee').order_by('-final_score', '-id')
        serializer = EvaluationResultListSerializer(qs, many=True)
        return Response(serializer.data)


class ApproveResultView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            result = EvaluationResult.objects.select_related('cycle', 'evaluatee').get(pk=pk)
        except EvaluationResult.DoesNotExist:
            raise NotFound("Result not found")

        if result.evaluatee_id == request.user.id:
            raise PermissionDenied("You cannot approve your own result")
        if not (is_university_admin(request.user) or is_manager_of(request.user, result.evaluatee)):
            raise PermissionDenied("Only the employee's manager or an administrator can approve this result")
        if result.status not in (ResultStatus.CALCULATED, ResultStatus.CALIBRATED):
            raise ValidationError(f"Only calculated or calibrated results can be approved (current status: {result.status})")

        from .models import WorkflowStep, ResultApproval
        step = WorkflowStep.objects.filter(cycle=result.cycle).first()
        if not step:
            step = WorkflowStep.objects.create(
                cycle=result.cycle,
                step_order=1,
                step_name="Manager Review",
                approver_type='DIRECT_MANAGER'
            )

        comment = request.data.get('comment', 'Approved by manager')
        now = timezone.now()

        with transaction.atomic():
            ResultApproval.objects.create(
                result=result,
                step=step,
                approver=request.user,
                decision='APPROVED',
                comment_text=comment,
                decided_at=now
            )
            result.status = ResultStatus.APPROVED
            result.updated_at = now
            result.save(update_fields=['status', 'updated_at'])
            log_action(request, 'APPROVE_RESULT', 'RESULT', result.id)

        return Response({
            "success": True,
            "message": "Evaluation result approved successfully",
            "result_id": result.id,
            "status": result.status
        })

