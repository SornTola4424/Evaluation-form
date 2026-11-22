from django.utils import timezone
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import NotFound, PermissionDenied
from drf_spectacular.utils import extend_schema

from .models import Goal, GoalUpdate, DevelopmentPlan, OneOnOneMeeting, GoalStatus
from .serializers import (
    GoalSerializer,
    GoalCreateSerializer,
    GoalUpdateSerializer,
    DevelopmentPlanSerializer,
    OneOnOneMeetingSerializer
)
from apps.organization.models import UserOrgMembership

class GoalListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: GoalSerializer(many=True)})
    def get(self, request):
        user = request.user
        view_scope = request.query_params.get('scope', 'my')

        if view_scope == 'team' and (user.is_staff or user.is_superuser or UserOrgMembership.objects.filter(manager=user).exists()):
            subordinate_ids = list(UserOrgMembership.objects.filter(manager=user).values_list('user_id', flat=True))
            qs = Goal.objects.filter(user_id__in=subordinate_ids + [user.id])
        else:
            qs = Goal.objects.filter(user=user)

        cycle_id = request.query_params.get('cycle_id')
        if cycle_id:
            qs = qs.filter(cycle_id=cycle_id)

        status_param = request.query_params.get('status')
        if status_param:
            qs = qs.filter(status=status_param)

        qs = qs.select_related('user', 'cycle').prefetch_related('updates__updated_by').order_by('-created_at')
        serializer = GoalSerializer(qs, many=True)
        return Response(serializer.data)

    @extend_schema(request=GoalCreateSerializer, responses={201: GoalSerializer})
    def post(self, request):
        serializer = GoalCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        goal = serializer.save(user=request.user)
        full = Goal.objects.select_related('user', 'cycle').get(pk=goal.id)
        return Response(GoalSerializer(full).data, status=status.HTTP_201_CREATED)

class GoalDetailUpdateView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        try:
            goal = Goal.objects.get(pk=pk)
        except Goal.DoesNotExist:
            raise NotFound("Goal not found")

        if goal.user_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("You can only update your own goals")

        new_progress = request.data.get('progress_pct')
        comment = request.data.get('comment', 'Progress updated')
        new_status = request.data.get('status')

        now = timezone.now()
        if new_progress is not None:
            new_progress = int(new_progress)
            goal.progress_pct = new_progress
            if new_progress >= 100:
                goal.status = GoalStatus.ACHIEVED
            elif new_status:
                goal.status = new_status
            goal.updated_at = now
            goal.save()

            GoalUpdate.objects.create(
                goal=goal,
                progress_pct=new_progress,
                comment_text=comment,
                updated_by=request.user,
                created_at=now
            )

        full = Goal.objects.select_related('user', 'cycle').prefetch_related('updates__updated_by').get(pk=goal.id)
        return Response(GoalSerializer(full).data)

    def delete(self, request, pk):
        try:
            goal = Goal.objects.get(pk=pk)
        except Goal.DoesNotExist:
            raise NotFound("Goal not found")

        if goal.user_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("You cannot delete this goal")

        goal.delete()
        return Response({"success": True, "message": "Goal deleted successfully"})

class DevelopmentPlanListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.is_superuser or user.is_staff:
            qs = DevelopmentPlan.objects.all()
        else:
            qs = DevelopmentPlan.objects.filter(result__evaluatee=user)

        qs = qs.select_related('result__evaluatee', 'result__cycle').order_by('-created_at')
        return Response(DevelopmentPlanSerializer(qs, many=True).data)

    def post(self, request):
        result_id = request.data.get('result_id')
        area = request.data.get('area_for_growth', '')
        action = request.data.get('action_plan', '')
        target = request.data.get('target_date')

        plan = DevelopmentPlan.objects.create(
            result_id=result_id,
            area_for_growth=area,
            action_plan=action,
            target_date=target
        )
        return Response(DevelopmentPlanSerializer(plan).data, status=status.HTTP_201_CREATED)

class OneOnOneMeetingListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        from django.db import models
        qs = OneOnOneMeeting.objects.filter(models.Q(manager=user) | models.Q(employee=user))
        qs = qs.select_related('manager', 'employee', 'cycle').order_by('-meeting_date')
        return Response(OneOnOneMeetingSerializer(qs, many=True).data)

    def post(self, request):
        employee_id = request.data.get('employee_id')
        cycle_id = request.data.get('cycle_id')
        date = request.data.get('meeting_date', timezone.now())
        notes = request.data.get('notes', '')
        actions = request.data.get('action_items', '')

        meeting = OneOnOneMeeting.objects.create(
            manager=request.user,
            employee_id=employee_id,
            cycle_id=cycle_id,
            meeting_date=date,
            notes=notes,
            action_items=actions
        )
        return Response(OneOnOneMeetingSerializer(meeting).data, status=status.HTTP_201_CREATED)
