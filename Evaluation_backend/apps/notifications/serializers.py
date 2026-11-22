from rest_framework import serializers
from .models import Notification, NotificationTemplate

class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = [
            'id',
            'user_id',
            'template_code',
            'channel',
            'title',
            'message',
            'link_url',
            'entity_type',
            'entity_id',
            'status',
            'sent_at',
            'read_at',
            'created_at',
        ]

class NotificationTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationTemplate
        fields = ['id', 'code', 'channel', 'subject', 'body', 'language']
