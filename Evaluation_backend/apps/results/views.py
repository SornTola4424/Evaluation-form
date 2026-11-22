from django.utils import timezone
from django.db import transaction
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
from apps.cycles.models import EvaluationCycle
from .serializers import (
    EvaluationResultListSerializer,
    EvaluationResultDetailSerializer,
    CalibrationResultItemSerializer,
    CalibrationAdjustRequestSerializer,
    AppealCreateSerializer,
    AcknowledgeRequestSerializer
)
from apps.evaluations.services.oracle_procs import OracleEvaluationProcs

class MyResultsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationResultListSerializer(many=True)})
    def get(self, request):
        qs = EvaluationResult.objects.filter(evaluatee=request.user)
        cycle_id = request.query_params.get('cycle_id')
        if cycle_id:
            qs = qs.filter(cycle_id=cycle_id)

        # Non-staff evaluatees can see results that are calculated/published/acknowledged
        if not (request.user.is_staff or request.user.is_superuser):
            qs = qs.filter(status__in=[ResultStatus.CALCULATED, ResultStatus.CALIBRATED, ResultStatus.APPROVED, ResultStatus.PUBLISHED, ResultStatus.ACKNOWLEDGED, 'DISPUTED'])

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

        # Permission check: Evaluatee, Manager, HR, or Superuser
        if (result.evaluatee_id != request.user.id and 
            not request.user.is_staff and 
            not request.user.is_superuser):
            raise PermissionDenied("You do not have permission to view this result")

        serializer = EvaluationResultDetailSerializer(result, context={'request': request})
        return Response(serializer.data)


class AcknowledgeResultView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=AcknowledgeRequestSerializer, responses={200: dict})
    def post(self, request, pk):
        try:
            result = EvaluationResult.objects.select_related('evaluatee').get(pk=pk)
        except EvaluationResult.DoesNotExist:
            raise NotFound("Result not found")

        if result.evaluatee_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("You can only acknowledge your own results")

        serializer = AcknowledgeRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        comment = serializer.validated_data.get('comment')

        now = timezone.now()
        result.status = ResultStatus.ACKNOWLEDGED
        result.acknowledged_at = now
        if comment:
            result.summary_comment = comment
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
            result = EvaluationResult.objects.select_related('evaluatee').get(pk=pk)
        except EvaluationResult.DoesNotExist:
            raise NotFound("Result not found")

        if result.evaluatee_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("You can only appeal your own results")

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

        return Response({
            "success": True,
            "message": "Appeal submitted successfully and is pending review",
            "appeal_id": appeal.id,
            "status": appeal.status,
        })


class CalibrationResultsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: dict})
    def get(self, request):
        qs = EvaluationResult.objects.select_related(
            'cycle',
            'evaluatee'
        ).prefetch_related(
            'adjustments__adjusted_by',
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
    permission_classes = [IsAuthenticated]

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

        # Session check / auto-resolution
        session_id = data.get('session_id')
        session = None
        if session_id:
            session = CalibrationSession.objects.filter(pk=session_id).first()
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

        # Call Oracle PL/SQL procedure SORNTOLA.pkg_evaluation.apply_calibration
        OracleEvaluationProcs.apply_calibration(
            session_id=session.id,
            result_id=result.id,
            new_score=float(new_score),
            reason=reason,
            user_id=request.user.id
        )

        result.refresh_from_db()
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
        from apps.organization.models import UserOrgMembership
        from django.db import models
        if user.is_superuser or user.is_staff:
            qs = EvaluationResult.objects.all()
        else:
            subordinate_ids = list(UserOrgMembership.objects.filter(manager=user).values_list('user_id', flat=True))
            qs = EvaluationResult.objects.filter(models.Q(evaluatee_id__in=subordinate_ids) | models.Q(evaluatee=user))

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
            result = EvaluationResult.objects.select_related('cycle').get(pk=pk)
        except EvaluationResult.DoesNotExist:
            raise NotFound("Result not found")

        from .models import WorkflowStep, ResultApproval
        step = WorkflowStep.objects.filter(cycle=result.cycle).first()
        if not step:
            step = WorkflowStep.objects.create(
                cycle=result.cycle,
                step_order=1,
                step_name="Manager Review",
                is_blocking=True
            )

        comment = request.data.get('comment', 'Approved by manager')
        now = timezone.now()

        with transaction.atomic():
            ResultApproval.objects.create(
                result=result,
                step=step,
                approver=request.user,
                action='APPROVED',
                comment_text=comment,
                action_at=now
            )
            result.status = ResultStatus.APPROVED
            result.updated_at = now
            result.save(update_fields=['status', 'updated_at'])

        return Response({
            "success": True,
            "message": "Evaluation result approved successfully",
            "result_id": result.id,
            "status": result.status
        })

