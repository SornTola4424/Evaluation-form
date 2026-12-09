import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from apps.forms.models import RatingBand

print("=== RATING BANDS ===")
for b in RatingBand.objects.all().order_by('-min_score'):
    print(f"Band {b.grade_code}: label='{b.label}', min={b.min_score}, max={b.max_score}, color={b.color_hex}")
