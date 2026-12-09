import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from apps.evaluations.models import EvaluationAssignment, Evaluation

print("=== ASSIGNMENTS FOR FORM 136 (RRRR) ===")
asgs = EvaluationAssignment.objects.filter(form_id=136)
for a in asgs:
    ev = getattr(a, 'evaluation', None)
    print(f"Asg #{a.id}: cycle_id={a.cycle_id} ({a.cycle.name if a.cycle else None}), form_id={a.form_id}, evaluator={a.evaluator.username if a.evaluator else None}, evaluatee={a.evaluatee.username if a.evaluatee else None}, rel={a.relationship_type}, eval_status={ev.status if ev else None}, score={ev.overall_score if ev else None}")
