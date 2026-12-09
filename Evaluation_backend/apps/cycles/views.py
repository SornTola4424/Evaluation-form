from django.db.models import Count
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import NotFound, PermissionDenied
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
from apps.results.models import EvaluationResult

def is_admin(user):
    from apps.common.permissions import is_university_admin
    return is_university_admin(user)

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
        # Bounded batch counts to avoid N+1
        asg_counts = dict(EvaluationAssignment.objects.values('cycle_id').annotate(c=Count('id')).values_list('cycle_id', 'c'))
        res_counts = dict(EvaluationResult.objects.values('cycle_id').annotate(c=Count('id')).values_list('cycle_id', 'c'))

        for c in cycles:
            c._assignments_count = asg_counts.get(c.id, 0)
            c._results_count = res_counts.get(c.id, 0)

        serializer = EvaluationCycleSerializer(cycles, many=True)
        return Response(serializer.data)

    @extend_schema(request=CreateEvaluationCycleSerializer, responses={201: EvaluationCycleSerializer})
    def post(self, request):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can create evaluation cycles")

        serializer = CreateEvaluationCycleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cycle = serializer.save(created_by=request.user)

        full_cycle = EvaluationCycle.objects.select_related('evaluation_type', 'period', 'created_by').get(pk=cycle.id)
        return Response(EvaluationCycleSerializer(full_cycle).data, status=status.HTTP_201_CREATED)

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

        cycle._assignments_count = EvaluationAssignment.objects.filter(cycle_id=cycle.id).count()
        cycle._results_count = EvaluationResult.objects.filter(cycle_id=cycle.id).count()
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

        full_cycle = EvaluationCycle.objects.select_related('evaluation_type', 'period', 'created_by').get(pk=cycle.id)
        return Response(EvaluationCycleSerializer(full_cycle).data)

    def delete(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can delete evaluation cycles")
        try:
            cycle = EvaluationCycle.objects.get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Evaluation cycle not found")

        cycle.delete()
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

        # Invoke Oracle PL/SQL function
        created_count = OracleEvaluationProcs.generate_assignments(cycle.id)

        # Update cycle status to OPEN if currently DRAFT
        if cycle.status == CycleStatus.DRAFT:
            cycle.status = CycleStatus.OPEN
            cycle.updated_at = timezone.now()
            cycle.save(update_fields=['status', 'updated_at'])

        return Response({
            "success": True,
            "message": f"Successfully generated {created_count} evaluation assignments via Oracle PKG_EVALUATION.",
            "assignments_generated": created_count,
            "cycle_status": cycle.status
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

        # Invoke Oracle PL/SQL procedure
        OracleEvaluationProcs.calculate_results(cycle.id)

        # Refresh results count
        res_count = EvaluationResult.objects.filter(cycle_id=cycle.id).count()

        return Response({
            "success": True,
            "message": f"Scoring engine calculated results for cycle {cycle.name} via PKG_EVALUATION.",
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

        # Invoke Oracle PL/SQL procedure
        OracleEvaluationProcs.publish_results(cycle.id)

        cycle.refresh_from_db()
        return Response({
            "success": True,
            "message": f"Results for cycle {cycle.name} have been published successfully.",
            "cycle_status": cycle.status
        })

class CycleCloseView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can close evaluation cycles")

        try:
            cycle = EvaluationCycle.objects.get(pk=pk)
        except EvaluationCycle.DoesNotExist:
            raise NotFound("Cycle not found")

        cycle.status = CycleStatus.CLOSED
        cycle.updated_at = timezone.now()
        cycle.save(update_fields=['status', 'updated_at'])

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
