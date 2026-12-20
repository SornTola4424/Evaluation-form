from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import is_manager_of, is_university_admin
from apps.cycles.models import CycleStatus, is_survey_cycle
from apps.notifications.models import Notification
from apps.results.models import EvaluationResult
from apps.results.services import RELEASED_STATUSES
from .models import Goal, GoalStatus, GoalUpdate, OneOnOneMeeting
from .serializers import (
    DiscussionInputSerializer, GoalProgressSerializer, GoalSerializer, MeetingSerializer
)


class ResultDiscussionView(APIView):
    """The manager's talk with the employee about a published result, and the goals they agreed."""
    permission_classes = [IsAuthenticated]

    def _load(self, request, pk):
        result = EvaluationResult.objects.select_related('cycle', 'evaluatee').filter(pk=pk).first()
        if result is None:
            raise NotFound("Result not found")
        can_lead = result.evaluatee_id != request.user.id and (
            is_university_admin(request.user) or is_manager_of(request.user, result.evaluatee)
        )
        if not can_lead and result.evaluatee_id != request.user.id:
            raise PermissionDenied("You do not have permission to view this discussion")
        return result, can_lead

    def _blocked_reason(self, result):
        if is_survey_cycle(result.cycle):
            return "Survey results do not need a discussion."
        if result.status not in RELEASED_STATUSES:
            return "The discussion takes place after HR publishes the result."
        if result.acknowledged_at is not None:
            return "The employee has already acknowledged this result."
        if result.cycle.status == CycleStatus.CLOSED:
            return "This cycle is closed."
        return None

    def _response(self, result, can_lead):
        meeting = OneOnOneMeeting.objects.select_related('manager').filter(
            cycle=result.cycle, employee=result.evaluatee
        ).first()
        goals = Goal.objects.filter(cycle=result.cycle, user=result.evaluatee).order_by('id')
        return Response({
            'meeting': MeetingSerializer(meeting).data if meeting else None,
            'goals': GoalSerializer(goals, many=True).data,
            'can_edit': can_lead and self._blocked_reason(result) is None,
        })

    def get(self, request, pk):
        return self._response(*self._load(request, pk))

    @extend_schema(request=DiscussionInputSerializer)
    def put(self, request, pk):
        result, can_lead = self._load(request, pk)
        if not can_lead:
            raise PermissionDenied("Only the employee's manager or HR can record the discussion")
        blocked = self._blocked_reason(result)
        if blocked:
            raise ValidationError(blocked)

        serializer = DiscussionInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            # Lock the result so that two saves cannot both create a meeting
            EvaluationResult.objects.select_for_update().get(pk=result.pk)
            meeting, created = OneOnOneMeeting.objects.update_or_create(
                cycle=result.cycle, employee=result.evaluatee,
                defaults={'manager': request.user, 'meeting_at': data['meeting_at'], 'notes': data['notes']},
            )
            # Until the employee acknowledges, the list can still be rewritten as a whole
            old = Goal.objects.filter(cycle=result.cycle, user=result.evaluatee)
            GoalUpdate.objects.filter(goal__in=old).delete()
            old.delete()
            for item in data['goals']:
                Goal.objects.create(
                    user=result.evaluatee, cycle=result.cycle, approved_by=request.user, **item
                )
            if created:
                Notification.objects.create(
                    user=result.evaluatee,
                    template_code='DISCUSSION_RECORDED',
                    title="Your review discussion was recorded",
                    message=f'Check your new goals for "{result.cycle.name}", then acknowledge or appeal the result.',
                    link_url=f'/my-results/{result.id}',
                    entity_type='RESULT',
                    entity_id=result.id,
                    status='SENT',
                )
        return self._response(result, can_lead)


class GoalProgressView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=GoalProgressSerializer, responses={200: GoalSerializer})
    def patch(self, request, pk):
        goal = Goal.objects.select_related('user').filter(pk=pk).first()
        if goal is None:
            raise NotFound("Goal not found")
        if not (goal.user_id == request.user.id or is_manager_of(request.user, goal.user)
                or is_university_admin(request.user)):
            raise PermissionDenied("You do not have permission to update this goal")

        serializer = GoalProgressSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        progress = data['progress_pct']

        with transaction.atomic():
            goal.progress_pct = progress
            goal.status = data.get('status') or (
                GoalStatus.COMPLETED if progress == 100
                else GoalStatus.ON_TRACK if progress > 0 else GoalStatus.NOT_STARTED
            )
            goal.updated_at = timezone.now()
            goal.save(update_fields=['progress_pct', 'status', 'updated_at'])
            GoalUpdate.objects.create(
                goal=goal, updated_by=request.user, progress_pct=progress, note=data.get('note')
            )
        return Response(GoalSerializer(goal).data)
