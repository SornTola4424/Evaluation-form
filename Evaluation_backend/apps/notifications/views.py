from django.utils import timezone
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import NotFound

from .models import Notification, NotificationTemplate, NotificationStatus
from .serializers import NotificationSerializer, NotificationTemplateSerializer

class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Notification.objects.filter(user=request.user).order_by('-created_at')[:50]
        unread_count = Notification.objects.filter(user=request.user, status__in=[NotificationStatus.PENDING, NotificationStatus.SENT]).count()
        return Response({
            "notifications": NotificationSerializer(qs, many=True).data,
            "unread_count": unread_count,
        })

class NotificationMarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            notif = Notification.objects.get(pk=pk, user=request.user)
        except Notification.DoesNotExist:
            raise NotFound("Notification not found")

        notif.status = NotificationStatus.READ
        notif.read_at = timezone.now()
        notif.save(update_fields=['status', 'read_at'])

        return Response({"success": True, "notification_id": notif.id, "status": notif.status})

class NotificationMarkAllReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        now = timezone.now()
        updated = Notification.objects.filter(
            user=request.user,
            status__in=[NotificationStatus.PENDING, NotificationStatus.SENT]
        ).update(status=NotificationStatus.READ, read_at=now)
        return Response({"success": True, "marked_count": updated})
