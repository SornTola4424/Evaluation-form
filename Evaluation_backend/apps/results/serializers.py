from decimal import Decimal
from rest_framework import serializers
from apps.cycles.models import is_survey_cycle
from apps.evaluations.models import EvaluationAssignment
from apps.evaluations.services.anonymity import hidden_groups, min_responses
from .services import needs_discussion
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

def result_title(result):
    """The review's name; for a survey, the name of the form people answered."""
    if is_survey_cycle(result.cycle):
        name = EvaluationAssignment.objects.filter(
            cycle_id=result.cycle_id, evaluatee_id=result.evaluatee_id
        ).values_list('form__name', flat=True).first()
        if name:
            return name
    return result.cycle.name


class RatingBandSerializer(serializers.ModelSerializer):
    class Meta:
        model = RatingBand
        fields = ['id', 'grade_code', 'label', 'min_score', 'max_score', 'color_hex']


class EvaluationResultListSerializer(serializers.ModelSerializer):
    cycle_name = serializers.SerializerMethodField()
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
            'response_count',
            'status',
            'published_at',
            'acknowledged_at',
        ]

    def get_cycle_name(self, obj):
        return result_title(obj)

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
    cycle_name = serializers.SerializerMethodField()
    cycle_code = serializers.CharField(source='cycle.code', read_only=True)
    evaluatee_name = serializers.SerializerMethodField()
    evaluatee_email = serializers.CharField(source='evaluatee.email', read_only=True)
    evaluatee_department = serializers.CharField(source='evaluatee.department', read_only=True)
    rating_band = serializers.SerializerMethodField()
    radar_data = serializers.SerializerMethodField()
    answer_analysis = serializers.SerializerMethodField()
    competency_scores = CompetencyScoreItemSerializer(many=True, read_only=True)
    is_anonymous = serializers.BooleanField(source='cycle.is_anonymous', read_only=True)
    is_masked = serializers.SerializerMethodField()
    hidden_groups = serializers.SerializerMethodField()
    mask_reason = serializers.SerializerMethodField()
    can_acknowledge = serializers.SerializerMethodField()
    can_appeal = serializers.SerializerMethodField()
    has_appealed = serializers.SerializerMethodField()
    appeal = serializers.SerializerMethodField()
    awaiting_discussion = serializers.SerializerMethodField()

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
            'answer_analysis',
            'competency_scores',
            'is_anonymous',
            'is_masked',
            'hidden_groups',
            'mask_reason',
            'can_acknowledge',
            'can_appeal',
            'has_appealed',
            'appeal',
            'awaiting_discussion',
        ]

    def get_cycle_name(self, obj):
        return result_title(obj)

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

    def _hidden_groups(self, obj):
        """Evaluator groups this viewer may not see because too few people answered."""
        if not hasattr(self, '_hidden_cache'):
            self._hidden_cache = {}
        if obj.pk not in self._hidden_cache:
            request = self.context.get('request')
            self._hidden_cache[obj.pk] = hidden_groups(request.user, obj.cycle, obj.evaluatee_id) if request else set()
        return self._hidden_cache[obj.pk]

    def get_is_masked(self, obj):
        return bool(self._hidden_groups(obj))

    def get_hidden_groups(self, obj):
        return sorted(self._hidden_groups(obj))

    def get_mask_reason(self, obj):
        hidden = self._hidden_groups(obj)
        if not hidden:
            return None
        names = " and ".join(sorted(group.lower() for group in hidden))
        return (
            f"The {names} scores and comments are hidden because fewer than {min_responses()} people answered."
        )

    def get_radar_data(self, obj):
        # Format for Recharts RadarChart:
        # [{ "subject": "Communication", "score": 4.2, "fullMark": 5.0 }]
        # One score per competency: everyone's ratings weighted by response count.
        # Self-ratings count only when nobody else rated that competency.
        by_competency = {}
        hidden = self._hidden_groups(obj)
        for cs in obj.competency_scores.all():
            if cs.relationship_type in hidden:
                continue
            by_competency.setdefault(cs.competency_id, []).append(cs)

        radar = []
        for scores in by_competency.values():
            scores = [cs for cs in scores if cs.relationship_type != 'SELF'] or scores
            total = sum(cs.response_count or 1 for cs in scores)
            competency = scores[0].competency
            radar.append({
                'subject': competency.name,
                'subject_km': competency.name_km or competency.name,
                'category': competency.category,
                'score': round(sum(float(cs.avg_score) * (cs.response_count or 1) for cs in scores) / total, 2),
                'fullMark': 5.0,
            })
        return radar

    def get_answer_analysis(self, obj):
        from apps.evaluations.models import EvaluationAnswer, EvaluationStatus
        answers = EvaluationAnswer.objects.filter(
            evaluation__assignment__cycle=obj.cycle,
            evaluation__assignment__evaluatee=obj.evaluatee,
            evaluation__status=EvaluationStatus.SUBMITTED,
        ).exclude(
            evaluation__assignment__relationship_type__in=self._hidden_groups(obj)
        ).select_related(
            'question',
            'question__section',
            'question__competency',
            'option',
        )

        grouped = {}
        for ans in answers:
            q = ans.question
            if not q:
                continue
            qid = q.id
            if qid not in grouped:
                grouped[qid] = {
                    'question_id': qid,
                    'question_text': q.question_text,
                    'question_text_km': q.question_text_km,
                    'question_type': q.question_type,
                    'section_title': q.section.title if q.section else '',
                    'section_order': q.section.sort_order if q.section else 0,
                    'sort_order': q.sort_order,
                    'competency_name': q.competency.name if q.competency else None,
                    'scores': [],
                    'na_count': 0,
                    'responders': set(),
                    'dist_counts': {},
                    'text_responses': [],
                }
            bucket = grouped[qid]
            if ans.is_not_applicable:
                bucket['na_count'] += 1
                continue

            # A multiple-choice answer has one row per ticked option: count the person once
            bucket['responders'].add(ans.evaluation_id)
            score_val = None
            if ans.rating_value is not None:
                score_val = float(ans.rating_value)
                label = str(int(score_val)) if score_val.is_integer() else str(score_val)
                bucket['dist_counts'][label] = bucket['dist_counts'].get(label, 0) + 1
            elif ans.option is not None:
                label = ans.option.label
                bucket['dist_counts'][label] = bucket['dist_counts'].get(label, 0) + 1
                if q.is_scored and ans.option.score_value is not None:
                    score_val = float(ans.option.score_value)
            else:
                # Plain facts, not scores: show what was answered without averaging it
                label = None
                if ans.number_value is not None:
                    label = f'{float(ans.number_value):g}'
                elif ans.bool_value is not None:
                    label = 'Yes' if ans.bool_value else 'No'
                elif ans.date_value is not None:
                    label = ans.date_value.isoformat()
                if label is not None:
                    bucket['dist_counts'][label] = bucket['dist_counts'].get(label, 0) + 1

            if score_val is not None:
                bucket['scores'].append(score_val)

            if ans.text_value and str(ans.text_value).strip():
                bucket['text_responses'].append(str(ans.text_value).strip())
            if ans.comment_text and str(ans.comment_text).strip():
                bucket['text_responses'].append(str(ans.comment_text).strip())

        items = sorted(grouped.values(), key=lambda x: (x['section_order'], x['sort_order'], x['question_id']))
        result = []
        for item in items:
            scores = item['scores']
            avg_score = round(sum(scores) / len(scores), 2) if scores else None
            distribution = [{'label': k, 'count': v} for k, v in sorted(item['dist_counts'].items())]
            result.append({
                'question_id': item['question_id'],
                'question_text': item['question_text'],
                'question_text_km': item['question_text_km'],
                'question_type': item['question_type'],
                'section_title': item['section_title'],
                'competency_name': item['competency_name'],
                'response_count': len(item['responders']),
                'na_count': item['na_count'],
                'avg_score': avg_score,
                'distribution': distribution,
                'text_responses': item['text_responses'],
            })
        return result

    def get_can_acknowledge(self, obj):
        user = self.context.get('request').user if self.context.get('request') else None
        if not user:
            return False
        return (obj.evaluatee_id == user.id and 
                obj.status == ResultStatus.PUBLISHED and 
                obj.acknowledged_at is None and
                not needs_discussion(obj))

    def get_can_appeal(self, obj):
        user = self.context.get('request').user if self.context.get('request') else None
        if not user:
            return False
        return (obj.evaluatee_id == user.id and 
                obj.status == ResultStatus.PUBLISHED and 
                obj.acknowledged_at is None and
                obj.cycle.status != 'CLOSED' and
                not obj.appeals.exists())

    def get_has_appealed(self, obj):
        return obj.appeals.exists()

    def get_appeal(self, obj):
        appeal = obj.appeals.order_by('-id').first()
        if not appeal:
            return None
        return {'status': appeal.status, 'reason': appeal.reason, 'resolution': appeal.resolution}

    def get_awaiting_discussion(self, obj):
        return obj.acknowledged_at is None and needs_discussion(obj)

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        hidden = self._hidden_groups(instance)
        for group in hidden:
            ret[f'{group.lower()}_score'] = None
        ret['competency_scores'] = [
            cs for cs in ret['competency_scores'] if cs['relationship_type'] not in hidden
        ]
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
    appeal_reason = serializers.SerializerMethodField()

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
            'appeal_reason',
        ]

    def get_evaluatee_name(self, obj):
        return obj.evaluatee.get_full_name() or obj.evaluatee.username

    def get_grade_color_hex(self, obj):
        return get_grade_color_cached(obj.final_grade)

    def get_appeal_reason(self, obj):
        open_appeals = [a for a in obj.appeals.all() if a.status in ('OPEN', 'UNDER_REVIEW')]
        return open_appeals[-1].reason if open_appeals else None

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
    session_id = serializers.IntegerField(required=False, allow_null=True)
    result_id = serializers.IntegerField()
    new_score = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=Decimal('1.0'), max_value=Decimal('5.0'))
    reason = serializers.CharField(min_length=5, max_length=1000, required=True, allow_blank=False)


class AppealCreateSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=10, required=True, allow_blank=False)


class AppealRejectSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=10, required=True, allow_blank=False)


class AcknowledgeRequestSerializer(serializers.Serializer):
    comment = serializers.CharField(required=False, allow_blank=True, allow_null=True)
