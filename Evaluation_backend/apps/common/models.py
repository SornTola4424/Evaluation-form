from django.db import models

class OracleEmptyStringCleanMixin:
    """
    In Oracle, '' (empty string) is stored as NULL.
    This mixin cleans model fields prior to saving so empty strings are set to None.
    """
    def clean(self):
        super().clean()
        for field in self._meta.fields:
            if isinstance(field, (models.CharField, models.TextField)) and field.null:
                val = getattr(self, field.name, None)
                if val == "":
                    setattr(self, field.name, None)

    def save(self, *args, **kwargs):
        for field in self._meta.fields:
            if isinstance(field, (models.CharField, models.TextField)) and field.null:
                val = getattr(self, field.name, None)
                if val == "":
                    setattr(self, field.name, None)
        super().save(*args, **kwargs)
