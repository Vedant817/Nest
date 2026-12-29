"""Decorator for API Cache."""

# ruff: noqa: SLF001 https://docs.astral.sh/ruff/rules/private-member-access/

import logging
from functools import wraps
from http import HTTPStatus

from django.conf import settings
from django.core.cache import cache
from django.http import HttpRequest

logger = logging.getLogger(__name__)

# App labels whose data changes must invalidate cached REST API responses.
API_CACHE_INVALIDATING_APP_LABELS = frozenset({"core", "github", "mentorship", "nest", "owasp"})


def _get_cache_version(prefix: str) -> str:
    """Return the current REST API cache version for the given prefix."""
    try:
        return str(cache.get(f"{prefix}:version") or 1)
    except Exception:
        logger.exception("Failed to read API cache version for prefix '%s'", prefix)
        return "1"


def invalidate_api_cache() -> None:
    """Invalidate all cached REST API responses by bumping the cache version.

    Bump is intentionally cheap (a single counter increment) so it can be
    called on every relevant data write during long-running syncs.
    """
    prefix = settings.API_CACHE_PREFIX
    version_key = f"{prefix}:version"
    try:
        cache.incr(version_key)
    except ValueError:
        try:
            cache.set(version_key, 2, timeout=settings.API_CACHE_TIME_SECONDS + 3600)
        except Exception:
            logger.exception("Failed to bump API cache version for prefix '%s'", prefix)
    except Exception:
        logger.exception("Failed to bump API cache version for prefix '%s'", prefix)


def invalidate_api_cache_on_model_change(sender, **kwargs) -> None:
    """Invalidate the REST API cache when REST-visible model data changes.

    Args:
        sender: The model class that sent the signal.
        kwargs: Signal keyword arguments (`raw` is True for loaddata fixtures).

    """
    if kwargs.get("raw"):
        return

    if sender._meta.app_label in API_CACHE_INVALIDATING_APP_LABELS:
        invalidate_api_cache()


def generate_key(
    request: HttpRequest,
    prefix: str,
):
    """Generate a cache key for a request."""
    # Suppress warning as this generates an internal cache key, not a user-facing HTML response.
    return f"{prefix}:v{_get_cache_version(prefix)}:{request.get_full_path()}"  # NOSEMGREP: python.flask.security.audit.directly-returned-format-string.directly-returned-format-string  # noqa: E501


def cache_response(
    ttl: int | None = None,
    prefix: str | None = None,
):
    """Cache API responses for GET and HEAD requests.

    Args:
        ttl (int): The time-to-live for the cache entry in seconds.
        prefix (str): A prefix for the cache key.

    """
    if ttl is None:
        ttl = settings.API_CACHE_TIME_SECONDS

    if prefix is None:
        prefix = settings.API_CACHE_PREFIX

    def decorator(view_func):
        @wraps(view_func)
        def _wrapper(request, *args, **kwargs):
            if request.method not in ("GET", "HEAD"):
                return view_func(request, *args, **kwargs)

            cache_key = generate_key(
                request=request,
                prefix=prefix,
            )
            if response := cache.get(cache_key):
                return response

            response = view_func(request, *args, **kwargs)
            if response.status_code == HTTPStatus.OK:
                cache.set(cache_key, response, timeout=ttl)
            return response

        return _wrapper

    return decorator
