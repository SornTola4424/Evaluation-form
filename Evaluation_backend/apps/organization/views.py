from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import generics

from apps.common.permissions import IsHRAdmin
from .models import OrgUnit, Position
from .serializers import OrgUnitSerializer, PositionSerializer


class OrgUnitMixin:
    permission_classes = [IsHRAdmin]
    serializer_class = OrgUnitSerializer
    pagination_class = None

    def get_queryset(self):
        return OrgUnit.objects.select_related('parent').annotate(
            members_count=Count('memberships', filter=Q(memberships__end_date__isnull=True, memberships__user__is_active=True))
        ).order_by('name')


class OrgUnitListCreateView(OrgUnitMixin, generics.ListCreateAPIView):
    pass


class OrgUnitDetailView(OrgUnitMixin, generics.RetrieveUpdateAPIView):
    def perform_update(self, serializer):
        serializer.save(updated_at=timezone.now())


class PositionMixin:
    permission_classes = [IsHRAdmin]
    serializer_class = PositionSerializer
    pagination_class = None
    queryset = Position.objects.order_by('title')


class PositionListCreateView(PositionMixin, generics.ListCreateAPIView):
    pass


class PositionDetailView(PositionMixin, generics.RetrieveUpdateAPIView):
    pass
