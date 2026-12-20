from rest_framework import serializers
from .models import OrgUnit, Position, UnitType, UserOrgMembership


class OrgUnitSerializer(serializers.ModelSerializer):
    unit_type = serializers.ChoiceField(choices=UnitType.choices, default='DEPARTMENT')
    parent_id = serializers.PrimaryKeyRelatedField(
        source='parent', queryset=OrgUnit.objects.all(), required=False, allow_null=True
    )
    parent_name = serializers.CharField(source='parent.name', read_only=True, default=None)
    members_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = OrgUnit
        fields = ['id', 'code', 'name', 'name_km', 'unit_type', 'parent_id', 'parent_name', 'is_active', 'members_count']

    def validate_parent_id(self, parent):
        ancestor = parent
        while ancestor is not None and self.instance is not None:
            if ancestor.pk == self.instance.pk:
                raise serializers.ValidationError("A department cannot belong to itself or to one of its own units.")
            ancestor = ancestor.parent
        return parent

    def validate_is_active(self, value):
        if not value and self.instance and UserOrgMembership.objects.filter(
            org_unit=self.instance, end_date__isnull=True, user__is_active=True
        ).exists():
            raise serializers.ValidationError("Move its employees to another department first.")
        return value


class PositionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Position
        fields = ['id', 'code', 'title', 'title_km', 'job_level', 'is_active']
