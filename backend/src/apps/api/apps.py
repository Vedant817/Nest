"""API app config."""

from django.apps import AppConfig


class ApiConfig(AppConfig):
    """API app config."""

    name = "apps.api"

    def ready(self):
        """Connect REST API cache invalidation signals."""
        super().ready()
        from django.db.models.signals import m2m_changed, post_delete, post_save  # noqa: PLC0415

        from apps.api.decorators.cache import invalidate_api_cache_on_model_change  # noqa: PLC0415

        post_save.connect(
            invalidate_api_cache_on_model_change,
            dispatch_uid="api.invalidate_cache_post_save",
        )
        post_delete.connect(
            invalidate_api_cache_on_model_change,
            dispatch_uid="api.invalidate_cache_post_delete",
        )
        m2m_changed.connect(
            invalidate_api_cache_on_model_change,
            dispatch_uid="api.invalidate_cache_m2m_changed",
        )
