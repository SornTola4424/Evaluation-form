from datetime import timedelta
from django.utils import timezone
from rest_framework import serializers
from .models import Goal, GoalStatus, OneOnOneMeeting


class GoalSerializer(serializers.ModelSerializer):
    class Meta:
        model = Goal
        fields = ['id', 'title', 'description', 'due_date', 'progress_pct', 'status', 'updated_at']


class MeetingSerializer(serializers.ModelSerializer):
    manager_name = serializers.SerializerMethodField()

    class Meta:
        model = OneOnOneMeeting
        fields = ['id', 'manager_name', 'meeting_at', 'notes']

    def get_manager_name(self, obj):
        return obj.manager.get_full_name() or obj.manager.username


class GoalInputSerializer(serializers.Serializer):
    title = serializers.CharField(min_length=3, max_length=300)
    description = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    due_date = serializers.DateField(required=False, allow_null=True)


class DiscussionInputSerializer(serializers.Serializer):
    meeting_at = serializers.DateTimeField()
    notes = serializers.CharField(min_length=5)
    goals = GoalInputSerializer(many=True, allow_empty=False, max_length=10)

    def validate_meeting_at(self, value):
        if value > timezone.now() + timedelta(minutes=5):
            raise serializers.ValidationError("Record the discussion after it has taken place.")
        return value


class GoalProgressSerializer(serializers.Serializer):
    progress_pct = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=100)
    status = serializers.ChoiceField(choices=GoalStatus.choices, required=False)
    note = serializers.CharField(required=False, allow_blank=True, allow_null=True)
