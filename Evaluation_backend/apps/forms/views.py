from django.db.models import Count
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import NotFound, PermissionDenied
from drf_spectacular.utils import extend_schema

from .models import (
    RatingScale,
    RatingScaleLevel,
    Competency,
    EvaluationForm,
    FormSection,
    FormQuestion,
    QuestionOption
)
from .serializers import (
    CompetencySerializer,
    RatingScaleSerializer,
    EvaluationFormListSerializer,
    EvaluationFormDetailSerializer,
    CreateEvaluationFormSerializer,
    CreateSectionSerializer,
    CreateQuestionSerializer,
    FormQuestionSerializer
)

def is_admin(user):
    if user.is_staff or user.is_superuser:
        return True
    if hasattr(user, 'has_any_role') and user.has_any_role(['SUPER_ADMIN', 'HR_ADMIN']):
        return True
    return False

class EvaluationFormListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationFormListSerializer(many=True)})
    def get(self, request):
        qs = EvaluationForm.objects.select_related('evaluation_type', 'created_by').order_by('-updated_at', '-id')
        forms = list(qs)

        # Batch counts to avoid N+1
        sec_counts = dict(FormSection.objects.values('form_id').annotate(c=Count('id')).values_list('form_id', 'c'))
        q_counts = dict(FormQuestion.objects.values('section__form_id').annotate(c=Count('id')).values_list('section__form_id', 'c'))

        for f in forms:
            f._sections_count = sec_counts.get(f.id, 0)
            f._questions_count = q_counts.get(f.id, 0)

        serializer = EvaluationFormListSerializer(forms, many=True)
        return Response(serializer.data)

    @extend_schema(request=CreateEvaluationFormSerializer, responses={201: EvaluationFormDetailSerializer})
    def post(self, request):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can create evaluation forms")

        serializer = CreateEvaluationFormSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        form = serializer.save(created_by=request.user)

        # Re-fetch with prefetches for detailed response
        detailed_form = EvaluationForm.objects.select_related(
            'evaluation_type',
            'default_scale'
        ).prefetch_related(
            'sections__questions__options',
            'sections__questions__scale__levels',
            'sections__questions__competency'
        ).get(pk=form.id)

        return Response(EvaluationFormDetailSerializer(detailed_form).data, status=status.HTTP_201_CREATED)

class EvaluationFormDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: EvaluationFormDetailSerializer})
    def get(self, request, pk):
        try:
            form = EvaluationForm.objects.select_related(
                'evaluation_type',
                'default_scale'
            ).prefetch_related(
                'sections__questions__options',
                'sections__questions__scale__levels',
                'sections__questions__competency'
            ).get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Evaluation form not found")

        serializer = EvaluationFormDetailSerializer(form)
        return Response(serializer.data)

    def put(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can edit evaluation forms")
        try:
            form = EvaluationForm.objects.get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Evaluation form not found")

        serializer = CreateEvaluationFormSerializer(form, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        detailed_form = EvaluationForm.objects.select_related(
            'evaluation_type',
            'default_scale'
        ).prefetch_related(
            'sections__questions__options',
            'sections__questions__scale__levels',
            'sections__questions__competency'
        ).get(pk=form.id)
        return Response(EvaluationFormDetailSerializer(detailed_form).data)

    def delete(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can delete evaluation forms")
        try:
            form = EvaluationForm.objects.get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Evaluation form not found")

        form.delete()
        return Response({"success": True, "message": "Evaluation form deleted successfully"})

class FormAddSectionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can modify form sections")

        try:
            form = EvaluationForm.objects.get(pk=pk)
        except EvaluationForm.DoesNotExist:
            raise NotFound("Form not found")

        serializer = CreateSectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        section = serializer.save(form=form)
        return Response({
            "success": True,
            "section_id": section.id,
            "title": section.title
        }, status=status.HTTP_201_CREATED)

class FormSectionDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can delete form sections")
        try:
            section = FormSection.objects.get(pk=pk)
        except FormSection.DoesNotExist:
            raise NotFound("Section not found")
        section.delete()
        return Response({"success": True, "message": "Section deleted successfully"})

class FormAddQuestionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can modify form questions")

        try:
            section = FormSection.objects.get(pk=pk)
        except FormSection.DoesNotExist:
            raise NotFound("Section not found")

        serializer = CreateQuestionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        question = serializer.save(section=section)
        return Response(FormQuestionSerializer(question).data, status=status.HTTP_201_CREATED)

class FormQuestionDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):
        if not is_admin(request.user):
            raise PermissionDenied("Only administrators can delete questions")
        try:
            question = FormQuestion.objects.get(pk=pk)
        except FormQuestion.DoesNotExist:
            raise NotFound("Question not found")
        question.delete()
        return Response({"success": True, "message": "Question deleted successfully"})

class CompetencyListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    queryset = Competency.objects.filter(is_active=True).order_by('category', 'name')
    serializer_class = CompetencySerializer
    pagination_class = None

class RatingScaleListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    queryset = RatingScale.objects.prefetch_related('levels').order_by('id')
    serializer_class = RatingScaleSerializer
    pagination_class = None
