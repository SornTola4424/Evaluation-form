from decimal import Decimal
from rest_framework import serializers
from .models import (
    EvaluationResult,
    CompetencyResult,
    CalibrationSession,
    CalibrationAdjustment,
    Appeal,
    ResultStatus
)
from apps.forms.models import RatingBand, Competency

_BAND_COLOR_CACHE = None

def get_grade_color_cached(grade_code):
    global _BAND_COLOR_CACHE
    if _BAND_COLOR_CACHE is None:
        try:
            _BAND_COLOR_CACHE = {b.grade_code: b.color_hex for b in RatingBand.objects.all()}
        except Exception:
            _BAND_COLOR_CACHE = {}
    return _BAND_COLOR_CACHE.get(grade_code, '#16a34a')

class RatingBandSerializer(serializers.ModelSerializer):
    class Meta:
        model = RatingBand
        fields = ['id', 'grade_code', 'label', 'min_score', 'max_score', 'color_hex']


class EvaluationResultListSerializer(serializers.ModelSerializer):
    cycle_name = serializers.CharField(source='cycle.name', read_only=True)
    cycle_code = serializers.CharField(source='cycle.code', read_only=True)
    evaluatee_name = serializers.SerializerMethodField()
    color_hex = serializers.SerializerMethodField()

    class Meta:
        model = EvaluationResult
        fields = [
            'id',
            'cycle_id',
            'cycle_name',
            'cycle_code',
            'evaluatee_id',
            'evaluatee_name',
            'calculated_score',
            'calibrated_score',
            'final_score',
            'final_grade',
            'color_hex',
            'status',
            'published_at',
            'acknowledged_at',
        ]

    def get_evaluatee_name(self, obj):
        return obj.evaluatee.get_full_name() or obj.evaluatee.username

    def get_color_hex(self, obj):
        return get_grade_color_cached(obj.final_grade)


class CompetencyScoreItemSerializer(serializers.ModelSerializer):
    competency_code = serializers.CharField(source='competency.code', read_only=True)
    competency_name = serializers.CharField(source='competency.name', read_only=True)
    competency_name_km = serializers.CharField(source='competency.name_km', read_only=True)
    category = serializers.CharField(source='competency.category', read_only=True)

    class Meta:
        model = CompetencyResult
        fields = [
            'id',
            'competency_id',
            'competency_code',
            'competency_name',
            'competency_name_km',
            'category',
            'relationship_type',
            'avg_score',
            'response_count',
        ]


class EvaluationResultDetailSerializer(serializers.ModelSerializer):
    cycle_name = serializers.CharField(source='cycle.name', read_only=True)
    cycle_code = serializers.CharField(source='cycle.code', read_only=True)
    evaluatee_name = serializers.SerializerMethodField()
    evaluatee_email = serializers.CharField(source='evaluatee.email', read_only=True)
    evaluatee_department = serializers.CharField(source='evaluatee.department', read_only=True)
    rating_band = serializers.SerializerMethodField()
    radar_data = serializers.SerializerMethodField()
    competency_scores = CompetencyScoreItemSerializer(many=True, read_only=True)
    is_anonymous = serializers.BooleanField(source='cycle.is_anonymous', read_only=True)
    is_masked = serializers.SerializerMethodField()
    mask_reason = serializers.SerializerMethodField()
    can_acknowledge = serializers.SerializerMethodField()
    can_appeal = serializers.SerializerMethodField()
    has_appealed = serializers.SerializerMethodField()

    class Meta:
        model = EvaluationResult
        fields = [
            'id',
            'cycle_id',
            'cycle_name',
            'cycle_code',
            'evaluatee_id',
            'evaluatee_name',
            'evaluatee_email',
            'evaluatee_department',
            'self_score',
            'manager_score',
            'peer_score',
            'subordinate_score',
            'student_score',
            'calculated_score',
            'calibrated_score',
            'final_score',
            'final_grade',
            'rank_in_unit',
            'response_count',
            'status',
            'summary_comment',
            'published_at',
            'acknowledged_at',
            'rating_band',
            'radar_data',
            'competency_scores',
            'is_anonymous',
            'is_masked',
            'mask_reason',
            'can_acknowledge',
            'can_appeal',
            'has_appealed',
        ]

    def get_evaluatee_name(self, obj):
        return obj.evaluatee.get_full_name() or obj.evaluatee.username

    def get_rating_band(self, obj):
        band = RatingBand.objects.filter(grade_code=obj.final_grade).first()
        if band:
            return {
                'grade_code': band.grade_code,
                'label': band.label,
                'min_score': float(band.min_score),
                'max_score': float(band.max_score),
                'color_hex': band.color_hex or '#16a34a'
            }
        return {
            'grade_code': obj.final_grade or 'N/A',
            'label': 'Standard',
            'min_score': 0,
            'max_score': 5,
            'color_hex': '#16a34a'
        }

    def _should_mask(self, obj):
        # Mask if cycle is anonymous and response_count is below threshold (default 3)
        # and requester is not super admin
        user = self.context.get('request').user if self.context.get('request') else None
        if user and user.is_superuser:
            return False
        if obj.cycle.is_anonymous and (obj.response_count or 0) < 3:
            return True
        return False

    def get_is_masked(self, obj):
        return self._should_mask(obj)

    def get_mask_reason(self, obj):
        if self._should_mask(obj):
            return "Not enough data to display peer/manager breakdown (requires at least 3 responses)"
        return None

    def get_radar_data(self, obj):
        # Format for Recharts RadarChart:
        # [{ "subject": "Communication", "score": 4.2, "fullMark": 5.0 }]
        comp_scores = obj.competency_scores.all()
        # Deduplicate by competency
        radar = []
        seen = set()
        for cs in comp_scores:
            if cs.competency_id not in seen:
                seen.add(cs.competency_id)
                radar.append({
                    'subject': cs.competency.name,
                    'subject_km': cs.competency.name_km or cs.competency.name,
                    'category': cs.competency.category,
                    'score': float(cs.avg_score),
                    'fullMark': 5.0,
                })
        return radar

    def get_can_acknowledge(self, obj):
        user = self.context.get('request').user if self.context.get('request') else None
        if not user:
            return False
        return (obj.evaluatee_id == user.id and 
                obj.status in (ResultStatus.PUBLISHED, 'APPROVED') and 
                obj.acknowledged_at is None)

    def get_can_appeal(self, obj):
        user = self.context.get('request').user if self.context.get('request') else None
        if not user:
            return False
        return (obj.evaluatee_id == user.id and 
                obj.status in (ResultStatus.PUBLISHED, ResultStatus.ACKNOWLEDGED, 'APPROVED') and 
                not obj.appeals.exists())

    def get_has_appealed(self, obj):
        return obj.appeals.exists()

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        # If masked, conceal peer_score, subordinate_score, and student_score
        if self._should_mask(instance):
            ret['peer_score'] = None
            ret['subordinate_score'] = None
            ret['student_score'] = None
        return ret


class CalibrationResultItemSerializer(serializers.ModelSerializer):
    cycle_name = serializers.CharField(source='cycle.name', read_only=True)
    evaluatee_name = serializers.SerializerMethodField()
    employee_id = serializers.CharField(source='evaluatee.employee_id', read_only=True)
    org_unit_name = serializers.CharField(source='evaluatee.department', read_only=True)
    position_title = serializers.CharField(source='evaluatee.position_title', read_only=True)
    grade_color_hex = serializers.SerializerMethodField()
    latest_adjustment_reason = serializers.SerializerMethodField()
    latest_adjusted_by = serializers.SerializerMethodField()

    class Meta:
        model = EvaluationResult
        fields = [
            'id',
            'cycle_id',
            'cycle_name',
            'evaluatee_id',
            'evaluatee_name',
            'employee_id',
            'org_unit_name',
            'position_title',
            'calculated_score',
            'calibrated_score',
            'final_score',
            'final_grade',
            'grade_color_hex',
            'rank_in_unit',
            'status',
            'latest_adjustment_reason',
            'latest_adjusted_by',
        ]

    def get_evaluatee_name(self, obj):
        return obj.evaluatee.get_full_name() or obj.evaluatee.username

    def get_grade_color_hex(self, obj):
        return get_grade_color_cached(obj.final_grade)

    def _get_latest_adjustment(self, obj):
        if hasattr(obj, '_prefetched_objects_cache') and 'adjustments' in obj._prefetched_objects_cache:
            adjs = list(obj.adjustments.all())
            if adjs:
                adjs.sort(key=lambda a: a.adjusted_at or a.id, reverse=True)
                return adjs[0]
            return None
        return obj.adjustments.order_by('-adjusted_at').first()

    def get_latest_adjustment_reason(self, obj):
        adj = self._get_latest_adjustment(obj)
        return adj.reason if adj else None

    def get_latest_adjusted_by(self, obj):
        adj = self._get_latest_adjustment(obj)
        return (adj.adjusted_by.get_full_name() or adj.adjusted_by.username) if adj else None


class CalibrationAdjustRequestSerializer(serializers.Serializer):
    session_id = serializers.IntegerField(required=False, default=1)
    result_id = serializers.IntegerField()
    new_score = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=Decimal('1.0'), max_value=Decimal('5.0'))
    reason = serializers.CharField(min_length=5, max_length=1000, required=True, allow_blank=False)


class AppealCreateSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=10, required=True, allow_blank=False)


class AcknowledgeRequestSerializer(serializers.Serializer):
    comment = serializers.CharField(required=False, allow_blank=True, allow_null=True)
