import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from apps.forms.models import EvaluationForm, FormQuestion
from apps.evaluations.models import EvaluationAnswer

form = EvaluationForm.objects.get(id=136)
print(f"Form {form.id} questions:")
for s in form.sections.all():
    print(f" Section {s.id}: {s.title}")
    for q in s.questions.all():
        print(f"   Question {q.id}: '{q.question_text}', competency={q.competency_id} ({q.competency.name if q.competency else None})")

answers = EvaluationAnswer.objects.filter(evaluation__assignment__form=form)
print(f"\nTotal answers submitted for Form {form.id}: {answers.count()}")
for a in answers:
    print(f"  Answer #{a.id}: question_id={a.question_id}, rating_value={a.rating_value}, text_value='{a.text_value}', comment='{a.comment_text}'")
