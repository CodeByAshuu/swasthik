"""Cache-backed sliding-window rate limiting utilities for auth and OTP endpoints."""

from django.core.cache import cache
from rest_framework.exceptions import Throttled


def enforce_rate_limit(scope: str, key: str, max_requests: int, window_seconds: int) -> None:
    """Increment counter for (scope, key) and raise Throttled if limit exceeded."""
    cache_key = f"rl:{scope}:{key}"
    current = cache.get(cache_key)
    if current is None:
        cache.set(cache_key, 1, timeout=window_seconds)
        return
    if int(current) >= max_requests:
        raise Throttled(
            detail="Too many requests. Please wait before trying again.",
            wait=window_seconds,
        )
    try:
        cache.incr(cache_key)
    except ValueError:
        cache.set(cache_key, 1, timeout=window_seconds)


def get_client_ip(request) -> str:
    """Extract client IP safely from request metadata."""
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        return xff.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "unknown")
