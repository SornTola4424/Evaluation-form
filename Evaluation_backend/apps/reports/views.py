from django.db import connection
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema

from .models import (
    CycleProgressView,
    OverdueAssignmentView,
    ResultsDetailView,
    UnitCompetencyAvgView,
    GradeDistributionView,
    ReportSnapshot
)
from .serializers import (
    CycleProgressSerializer,
    OverdueAssignmentSerializer,
    UnitCompetencyAvgSerializer,
    GradeDistributionSerializer,
    ReportSnapshotSerializer
)
from apps.cycles.models import EvaluationCycle

class ReportsSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: dict})
    def get(self, request):
        cycle_id = request.query_params.get('cycle_id')

        # 1. Cycle Progress from Oracle view v_cycle_progress
        progress_qs = CycleProgressView.objects.all()
        if cycle_id:
            progress_qs = progress_qs.filter(cycle_id=cycle_id)

        # 2. Grade Distribution from Oracle view v_grade_distribution
        grade_qs = GradeDistributionView.objects.all()
        if cycle_id:
            grade_qs = grade_qs.filter(cycle_id=cycle_id)

        # 3. Unit Competency Averages from Oracle view v_unit_competency_avg
        unit_qs = UnitCompetencyAvgView.objects.all()
        if cycle_id:
            unit_qs = unit_qs.filter(cycle_id=cycle_id)

        # 4. Overdue Assignments from Oracle view v_overdue_assignments
        overdue_qs = OverdueAssignmentView.objects.all()
        if cycle_id:
            overdue_qs = overdue_qs.filter(cycle_id=cycle_id)

        # Fallback if views have no data yet: generate live summary from cycles
        cycles = EvaluationCycle.objects.all().order_by('-start_date')
        cycles_data = [{"id": c.id, "name": c.name, "code": c.code, "status": c.status} for c in cycles]

        return Response({
            "cycles": cycles_data,
            "progress": CycleProgressSerializer(progress_qs, many=True).data,
            "grade_distribution": GradeDistributionSerializer(grade_qs, many=True).data,
            "unit_competency_averages": UnitCompetencyAvgSerializer(unit_qs, many=True).data,
            "overdue_assignments": OverdueAssignmentSerializer(overdue_qs[:50], many=True).data,
        })

class ReportSnapshotCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        cycle_id = request.data.get('cycle_id')
        report_type = request.data.get('report_type', 'EXECUTIVE_SUMMARY')
        snapshot_payload = request.data.get('snapshot_data', {})

        snapshot = ReportSnapshot.objects.create(
            cycle_id=cycle_id,
            report_type=report_type,
            snapshot_data=snapshot_payload,
            generated_by=request.user
        )
        return Response(ReportSnapshotSerializer(snapshot).data, status=status.HTTP_201_CREATED)
