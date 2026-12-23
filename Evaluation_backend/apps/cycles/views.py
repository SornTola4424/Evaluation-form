from datetime import timedelta
from django.db.models import Count, Q
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from drf_spectacular.utils import extend_schema

from .models import (
    AcademicPeriod,
    EvaluationType,
    EvaluationCycle,
    CycleScope,
    CycleForm,
    CycleStatus
)
from .serializers import (
    AcademicPeriodSerializer,
    EvaluationTypeSerializer,
    EvaluationCycleSerializer,
    CreateEvaluationCycleSerializer
)
from apps.evaluations.services.oracle_procs import OracleEvaluationProcs
from apps.evaluations.models import EvaluationAssignment
from apps.results.models import Appeal, EvaluationResult, ResultStatus
from apps.organization.models import UserOrgMembership
from apps.notifications.models import Notification
from apps.audit.services import log_action

def is_admin(user):
    from apps.common.permissions import is_university_admin
    return is_university_admin(user)

FINISHED_STATUSES = (CycleStatus.PUBLISHED, CycleStatus.CLOSED, 'CANCELLED')

def ensure_not_finished(cycle):
    if cycle.status in FINISHED_STATUSES:
        raise ValidationError(f"This cycle is already {cycle.status.lower()}.")

def attach_counts(cycles):
    """How far each cycle is. Two queries, however many cycles there are."""
    ids = [c.id for c in cycles]
    assignments = {
        row['cycle_id']: row for row in
        EvaluationAssignment.objects.filter(cycle_id__in=ids).values('cycle_id').annotate(
            total=Count('id'), done=Count('id', filter=Q(status='SUBMITTED')))
    }
    results = {
        row['cycle_id']: row for row in
        EvaluationResult.objects.filter(cycle_id__in=ids).values('cycle_id').annotate(
            total=Count('id'),
            approved=Count('id', filter=~Q(status__in=['DRAFT', ResultStatus.CALCULATED, ResultStatus.CALIBRATED])))
    }
    for c in cycles:
        c._assignments_count = assignments.get(c.id, {}).get('total', 0)
        c._submitted_count = assignments.get(c.id, {}).get('done', 0)
        c._results_count = results.get(c.id, {}).get('total', 0)
        c._approved_count = results.get(c.id, {}).get('approved', 0)

def serialize_cycle(cycle_id):
    cycle = EvaluationCycle.objects.select_related('evaluation_type', 'period', 'created_by').prefetch_related(
        'scopes__org_unit', 'scopes__position', 'cycle_forms__form'
    ).get(pk=cycle_id)
    attach_counts([cycle])
    return EvaluationCycleSerializer(cycle).data

class EvaluationCycleListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationCycleSerializer(many=True)})
    def get(self, request):
        qs = EvaluationCycle.objects.select_related('evaluation_type', 'period', 'created_by').prefetch_related(
            'scopes__org_unit',
            'scopes__position',
            'cycle_forms__form'
        ).order_by('-start_date', '-id')

        status_param = request.query_params.get('status')
        if status_param and status_param != 'ALL':
            qs = qs.filter(status=status_param)

        cycles = list(qs)
        attach_counts(cycles)

        serializer = EvaluationCycleSerializer(cycles, many=True)
        return Response(serializer.data)

    @extend_schema(request=CreateEvaluationCycleSerializer, responses={201: EvaluationCycleSerializer})
    def post(self, request):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can create evaluation cycles")

        serializer = CreateEvaluationCycleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cycle = serializer.save(created_by=request.user)
        log_action(request, 'CREATE_CYCLE', 'CYCLE', cycle.id, name=cycle.name)

        return Response(serialize_cycle(cycle.id), status=status.HTTP_201_CREATED)

class EvaluationCycleDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationCycleSerializer})
    def get(self, request, pk):
        try:
            cycle = EvaluationCycle.objects.select_related('evaluation_type', 'period', 'created_by').prefetch_related(
                'scopes__org_unit',
                'scopes__position',
                'cycle_forms__form'
            ).get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Evaluation cycle not found")

        attach_counts([cycle])
        return Response(EvaluationCycleSerializer(cycle).data)

    def put(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can update evaluation cycles")
        try:
            cycle = EvaluationCycle.objects.get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Evaluation cycle not found")

        serializer = CreateEvaluationCycleSerializer(cycle, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serialize_cycle(cycle.id))

    def delete(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can delete evaluation cycles")
        try:
            cycle = EvaluationCycle.objects.get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Evaluation cycle not found")

        # Oracle cascades a cycle's delete to its assignments, evaluations, answers,
        # results and appeals: once people have been assigned, only closing is safe.
        if cycle.assignments.exists():
            raise ValidationError(
                "This cycle already has evaluations, so it cannot be deleted. Close it instead."
            )
        cycle_id = cycle.id
        cycle.delete()
        log_action(request, 'DELETE_CYCLE', 'CYCLE', cycle_id, name=cycle.name)
        return Response({"success": True, "message": "Evaluation cycle deleted successfully"})

class CycleGenerateAssignmentsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can generate assignments")

        try:
            cycle = EvaluationCycle.objects.get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Cycle not found")

        ensure_not_finished(cycle)
        if not cycle.cycle_forms.exists():
            raise ValidationError("Choose the evaluation forms for this cycle first (Forms & Scope button).")

        with transaction.atomic():
            existing_ids = set(EvaluationAssignment.objects.filter(cycle=cycle).values_list('id', flat=True))

            # Invoke Oracle PL/SQL function
            created_count = OracleEvaluationProcs.generate_assignments(cycle.id)

            created = [
                a for a in EvaluationAssignment.objects.filter(cycle=cycle).select_related('evaluatee')
                if a.id not in existing_ids
            ]
            if not created and not existing_ids:
                raise ValidationError(
                    "No assignments could be created. In User Management, give employees a department "
                    "(and a manager, for manager reviews) first."
                )

            for assignment in created:
                if assignment.relationship_type == 'SELF':
                    title = "Self-evaluation to complete"
                else:
                    title = f"Evaluate {assignment.evaluatee.get_full_name() or assignment.evaluatee.username}"
                due = f" by {assignment.due_date}" if assignment.due_date else ""
                Notification.objects.create(
                    user_id=assignment.evaluator_id,
                    template_code='ASSIGNMENT_CREATED',
                    title=title[:200],
                    message=f'Please complete this evaluation for "{cycle.name}"{due}.',
                    link_url='/my-evaluations',
                    entity_type='ASSIGNMENT',
                    entity_id=assignment.id,
                    status='SENT',
                )

            log_action(request, 'ASSIGN_EVALUATIONS', 'CYCLE', cycle.id, name=cycle.name, count=created_count)

            # Update cycle status to OPEN if currently DRAFT
            if cycle.status == CycleStatus.DRAFT:
                cycle.status = CycleStatus.OPEN
                cycle.updated_at = timezone.now()
                cycle.save(update_fields=['status', 'updated_at'])

        return Response({
            "success": True,
            "message": f"{created_count} new evaluation(s) assigned.",
            "assignments_generated": created_count,
            "cycle_status": cycle.status
        })

class CycleRemindView(APIView):
    """One notice to every evaluator who still has evaluations to submit in this cycle."""
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can send reminders")
        try:
            cycle = EvaluationCycle.objects.get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Cycle not found")
        ensure_not_finished(cycle)

        waiting = list(
            EvaluationAssignment.objects.filter(cycle=cycle, status__in=['PENDING', 'IN_PROGRESS'])
            .order_by().values('evaluator_id').annotate(n=Count('id'))
        )
        if not waiting:
            raise ValidationError("Everyone has submitted their evaluations.")
        recent = set(Notification.objects.filter(
            template_code='DEADLINE_REMINDER', entity_type='CYCLE', entity_id=cycle.id,
            created_at__gte=timezone.now() - timedelta(hours=12),
        ).values_list('user_id', flat=True))
        to_remind = [row for row in waiting if row['evaluator_id'] not in recent]
        if not to_remind:
            raise ValidationError("Everyone who is late was already reminded in the last 12 hours.")

        due = f" by {cycle.evaluator_deadline}" if cycle.evaluator_deadline else ""
        with transaction.atomic():
            for row in to_remind:
                Notification.objects.create(
                    user_id=row['evaluator_id'],
                    template_code='DEADLINE_REMINDER',
                    title=f"Reminder: {row['n']} evaluation(s) to submit",
                    message=f'Please submit your evaluations for "{cycle.name}"{due}.',
                    link_url='/my-evaluations',
                    entity_type='CYCLE',
                    entity_id=cycle.id,
                    status='SENT',
                )
            log_action(request, 'SEND_REMINDER', 'CYCLE', cycle.id, name=cycle.name, people=len(to_remind))
        return Response({
            "success": True, "message": f"Reminder sent to {len(to_remind)} people.", "reminded": len(to_remind),
        })

class CycleCalculateResultsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can calculate results")

        try:
            cycle = EvaluationCycle.objects.get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Cycle not found")

        ensure_not_finished(cycle)
        if not EvaluationAssignment.objects.filter(cycle=cycle, status='SUBMITTED').exists():
            raise ValidationError("No evaluation has been submitted in this cycle yet.")

        # Invoke Oracle PL/SQL procedure
        OracleEvaluationProcs.calculate_results(cycle.id)
        log_action(request, 'CALCULATE_RESULTS', 'CYCLE', cycle.id, name=cycle.name)

        # Refresh results count
        res_count = EvaluationResult.objects.filter(cycle_id=cycle.id).count()

        return Response({
            "success": True,
            "message": f"Results of {cycle.name} calculated.",
            "results_count": res_count,
            "cycle_status": cycle.status
        })

class CyclePublishResultsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can publish results")

        try:
            cycle = EvaluationCycle.objects.get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Cycle not found")

        ensure_not_finished(cycle)
        if not EvaluationResult.objects.filter(
            cycle=cycle,
            status__in=[ResultStatus.CALCULATED, ResultStatus.CALIBRATED, ResultStatus.APPROVED],
            final_score__isnull=False,
        ).exists():
            raise ValidationError("Calculate the results before publishing them.")

        waiting = [
            r.evaluatee.get_full_name() or r.evaluatee.username
            for r in EvaluationResult.objects.filter(
                cycle=cycle, status__in=[ResultStatus.CALCULATED, ResultStatus.CALIBRATED]
            ).select_related('evaluatee').order_by('id')
        ]
        if waiting:
            names = ", ".join(waiting[:5]) + (f" and {len(waiting) - 5} more" if len(waiting) > 5 else "")
            raise ValidationError(
                f"{len(waiting)} result(s) are not approved yet: {names}. Their managers approve them in "
                "Team Reports; HR can approve on the Calibration Board."
            )

        with transaction.atomic():
            # Invoke Oracle PL/SQL procedure
            OracleEvaluationProcs.publish_results(cycle.id)
            self._invite_managers_to_discuss(cycle)
            log_action(request, 'PUBLISH_RESULTS', 'CYCLE', cycle.id, name=cycle.name)

        cycle.refresh_from_db()
        return Response({
            "success": True,
            "message": f"Results for cycle {cycle.name} have been published successfully.",
            "cycle_status": cycle.status
        })

    def _invite_managers_to_discuss(self, cycle):
        results = {
            r.evaluatee_id: r for r in
            EvaluationResult.objects.filter(cycle=cycle, status=ResultStatus.PUBLISHED).select_related('evaluatee')
        }
        memberships = UserOrgMembership.objects.filter(
            user_id__in=results, is_primary=True, end_date__isnull=True, manager__isnull=False
        )
        for membership in memberships:
            result = results[membership.user_id]
            name = result.evaluatee.get_full_name() or result.evaluatee.username
            Notification.objects.create(
                user_id=membership.manager_id,
                template_code='DISCUSSION_NEEDED',
                title=f"Meet with {name}"[:200],
                message=f'Discuss the result of "{cycle.name}" and agree on the next goals.',
                link_url=f'/my-results/{result.id}',
                entity_type='RESULT',
                entity_id=result.id,
                status='SENT',
            )

class CycleCloseView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can close evaluation cycles")

        try:
            cycle = EvaluationCycle.objects.get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Cycle not found")

        if cycle.status == CycleStatus.CLOSED:
            raise ValidationError("This cycle is already closed.")
        open_appeals = Appeal.objects.filter(
            result__cycle=cycle, status__in=['OPEN', 'UNDER_REVIEW']
        ).count()
        if open_appeals:
            raise ValidationError(
                f"{open_appeals} appeal(s) are still open. Accept or reject them on the Calibration Board first."
            )

        cycle.status = CycleStatus.CLOSED
        cycle.updated_at = timezone.now()
        cycle.save(update_fields=['status', 'updated_at'])
        log_action(request, 'CLOSE_CYCLE', 'CYCLE', cycle.id, name=cycle.name)

        return Response({
            "success": True,
            "message": f"Cycle {cycle.name} has been closed/archived successfully.",
            "cycle_status": cycle.status
        })

class AcademicPeriodListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    queryset = AcademicPeriod.objects.all().order_by('-start_date')
    serializer_class = AcademicPeriodSerializer
    pagination_class = None

class EvaluationTypeListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    queryset = EvaluationType.objects.all().order_by('name')
    serializer_class = EvaluationTypeSerializer
    pagination_class = None
