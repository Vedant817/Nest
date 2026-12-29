"""Common app models."""

# ruff: noqa: SLF001 https://docs.astral.sh/ruff/rules/private-member-access/

from django.db import models

BATCH_SIZE = 1000


class BulkSaveModel(models.Model):
    """Base model for bulk save action."""

    class Meta:
        """Meta options for BulkSaveModel."""

        abstract = True

    @staticmethod
    def bulk_save(model, objects, fields=None) -> None:
        """Bulk save objects.

        Args:
            model (Model): The Django model class.
            objects (list): List of model instances to save.
            fields (list, optional): List of fields to update.

        """
        model.objects.bulk_create((o for o in objects if not o.id), BATCH_SIZE)
        model.objects.bulk_update(
            (o for o in objects if o.id),
            fields=fields or [field.name for field in model._meta.fields if not field.primary_key],
            batch_size=BATCH_SIZE,
        )
        objects.clear()

        # Bulk writes bypass post_save signals; invalidate the REST API cache explicitly.
        from apps.api.decorators.cache import (  # noqa: PLC0415
            API_CACHE_INVALIDATING_APP_LABELS,
            invalidate_api_cache,
        )

        if model._meta.app_label in API_CACHE_INVALIDATING_APP_LABELS:
            invalidate_api_cache()


class TimestampedModel(models.Model):
    """Base model with auto created_at and updated_at fields."""

    class Meta:
        """Meta options for TimestampedModel."""

        abstract = True

    nest_created_at = models.DateTimeField(auto_now_add=True)
    nest_updated_at = models.DateTimeField(auto_now=True)
