from rest_framework import serializers
from .models import Goal, GoalUpdate, DevelopmentPlan, OneOnOneMeeting, GoalStatus

class GoalUpdateSerializer(serializers.ModelSerializer):
    updated_by_name = serializers.CharField(source='updated_by.get_full_name', read_only=True)

    class Meta:
        model = GoalUpdate
        fields = ['id', 'goal_id', 'progress_pct', 'comment_text', 'updated_by_id', 'updated_by_name', 'created_at']

class GoalSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.get_full_name', read_only=True)
    cycle_name = serializers.CharField(source='cycle.name', read_only=True)
    updates = GoalUpdateSerializer(many=True, read_only=True)

    class Meta:
        model = Goal
        fields = [
            'id',
            'user_id',
            'user_name',
            'cycle_id',
            'cycle_name',
            'title',
            'description',
            'category',
            'weight',
            'target_date',
            'progress_pct',
            'status',
            'parent_id',
            'created_at',
            'updated_at',
            'updates',
        ]

class GoalCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Goal
        fields = ['title', 'description', 'category', 'weight', 'target_date', 'cycle', 'status', 'parent']

class DevelopmentPlanSerializer(serializers.ModelSerializer):
    evaluatee_name = serializers.CharField(source='result.evaluatee.get_full_name', read_only=True)
    cycle_name = serializers.CharField(source='result.cycle.name', read_only=True)

    class Meta:
        model = DevelopmentPlan
        fields = ['id', 'result_id', 'evaluatee_name', 'cycle_name', 'area_for_growth', 'action_plan', 'target_date', 'status', 'created_at']

class OneOnOneMeetingSerializer(serializers.ModelSerializer):
    manager_name = serializers.CharField(source='manager.get_full_name', read_only=True)
    employee_name = serializers.CharField(source='employee.get_full_name', read_only=True)
    cycle_name = serializers.CharField(source='cycle.name', read_only=True)

    class Meta:
        model = OneOnOneMeeting
        fields = [
            'id',
            'manager_id',
            'manager_name',
            'employee_id',
            'employee_name',
            'cycle_id',
            'cycle_name',
            'meeting_date',
            'notes',
            'action_items',
            'status',
        ]
