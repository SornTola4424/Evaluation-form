import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from apps.cycles.models import EvaluationCycle

print("=== EVALUATION CYCLES ===")
for c in EvaluationCycle.objects.all().order_by('id'):
    print(f"Cycle ID {c.id}: [{c.code}] '{c.name}', status={c.status}")
