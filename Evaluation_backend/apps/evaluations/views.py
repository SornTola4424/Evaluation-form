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
from django.db import models

class TeamEvaluationsListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationAssignmentListSerializer(many=True)})
    def get(self, request):
        user = request.user
        if user.is_superuser or user.is_staff:
            qs = EvaluationAssignment.objects.all()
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
        qs = EvaluationAssignment.objects.filter(evaluator=request.user)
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
        try:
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
            ).get(pk=pk)
        except Evaluation.DoesNotExist:
            raise NotFound("Evaluation not found")

        # Permission check
        asg = evaluation.assignment
        if asg.evaluator_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied("You do not have permission to view this evaluation")

        serializer = EvaluationDetailSerializer(evaluation)
        return Response(serializer.data)


class EvaluationSaveAnswersView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=EvaluationSaveAnswersSerializer, responses={200: EvaluationSaveAnswersSerializer})
    def put(self, request, pk):
        try:
            evaluation = Evaluation.objects.select_related('assignment').get(pk=pk)
        except Evaluation.DoesNotExist:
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
        try:
            evaluation = Evaluation.objects.select_related('assignment').get(pk=pk)
        except Evaluation.DoesNotExist:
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
        OracleEvaluationProcs.submit_evaluation(evaluation_id=pk)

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
