import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from apps.accounts.models import User
from apps.forms.models import EvaluationForm, FormSection, FormQuestion
from apps.evaluations.models import Evaluation, EvaluationAssignment, EvaluationAnswer
from apps.results.models import EvaluationResult, CompetencyResult

print("=== FORMS FOR USER 51 (dddd vao) ===")
u51 = User.objects.get(id=51)
for f in EvaluationForm.objects.filter(created_by=u51):
    print(f"Form ID {f.id}: [{f.code}] '{f.name}' status={f.status}")
    evals = Evaluation.objects.filter(assignment__form=f)
    print(f"  Total evals: {evals.count()}, submitted: {evals.filter(status='SUBMITTED').count()}")
    for e in evals:
        asg = e.assignment
        print(f"    Eval #{e.id}: status={e.status}, score={e.overall_score}, evaluator={asg.evaluator.username if asg and asg.evaluator else None}, evaluatee={asg.evaluatee.username if asg and asg.evaluatee else None}, rel={asg.relationship_type if asg else None}")

print("\n=== ALL FORMS WITH CODE 'RRRR' ===")
for f in EvaluationForm.objects.filter(code__icontains='RRRR'):
    print(f"Form ID {f.id}: [{f.code}] '{f.name}' created_by={f.created_by.id if f.created_by else None} ({f.created_by.username if f.created_by else None})")
    evals = Evaluation.objects.filter(assignment__form=f)
    print(f"  Total evals: {evals.count()}")
    for e in evals:
        asg = e.assignment
        print(f"    Eval #{e.id}: status={e.status}, score={e.overall_score}, evaluator={asg.evaluator.username if asg.evaluator else None}, evaluatee={asg.evaluatee.username if asg.evaluatee else None}, submitted_at={e.submitted_at}")

print("\n=== EVALUATION RESULTS FOR USER 51 ===")
for r in EvaluationResult.objects.filter(evaluatee=u51):
    print(f"Result #{r.id}: cycle={r.cycle.name}, score={r.final_score}, grade={r.final_grade}, status={r.status}, comment='{r.summary_comment}'")
