"""
Proxy-aware rate limiting, DRF throttles, and per-identifier failed-login lockouts.
Uses Django's configured cache (DatabaseCache or RedisCache in production).
"""

import hashlib
import logging
import time
from functools import wraps
from typing import Tuple

logger = logging.getLogger("tracker.auth")

from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse, HttpResponse
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle

from tracker.services.identity import normalize_email, normalize_phone, normalize_username


def get_client_ip(request) -> str:
    """Extract client IP address safely, respecting configured trusted reverse proxies."""
    num_proxies = int(getattr(settings, "NUM_PROXIES", 1) or 1)
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    if xff:
        parts = [p.strip() for p in xff.split(",") if p.strip()]
        if parts:
            if len(parts) >= num_proxies:
                return parts[-num_proxies]
            return parts[0]
    return request.META.get("REMOTE_ADDR", "127.0.0.1")


class ProxyAwareAnonRateThrottle(AnonRateThrottle):
    def get_ident(self, request):
        return get_client_ip(request)


class ProxyAwareScopedRateThrottle(ScopedRateThrottle):
    def get_ident(self, request):
        return get_client_ip(request)


def _hash_key(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def check_rate_limit(scope: str, subject: str, limit: int, window_seconds: int) -> Tuple[bool, int]:
    """
    Fixed-window counter in cache.
    Returns (allowed, retry_after_seconds).
    """
    now = int(time.time())
    bucket = now // window_seconds
    retry_after = max(1, (bucket + 1) * window_seconds - now)
    cache_key = f"rl:{scope}:{_hash_key(subject)}:{bucket}"

    cache.add(cache_key, 0, timeout=window_seconds + 5)
    try:
        count = cache.incr(cache_key)
    except ValueError:
        cache.set(cache_key, 1, timeout=window_seconds + 5)
        count = 1

    if count > limit:
        return False, retry_after
    return True, 0


def rate_limit_by_ip(scope: str, limit: int, window_seconds: int = 60, methods=("POST",)):
    """
    Decorator for Django views replacing @ratelimit(key='ip').
    Uses get_client_ip(request) so limits are per real client IP behind proxies.
    """
    def decorator(view_func):
        @wraps(view_func)
        def wrapper(request, *args, **kwargs):
            if methods and request.method not in methods:
                return view_func(request, *args, **kwargs)

            ip = get_client_ip(request)
            allowed, retry_after = check_rate_limit(scope, ip, limit, window_seconds)
            if not allowed:
                accepts_json = (
                    "application/json" in (request.headers.get("Accept") or "")
                    or request.path.startswith("/api/")
                )
                if accepts_json:
                    resp = JsonResponse(
                        {
                            "error": f"Too many requests. Please try again in {retry_after} seconds.",
                            "code": "RATE_LIMITED",
                            "retry_after": retry_after,
                        },
                        status=429,
                    )
                else:
                    resp = HttpResponse(
                        f"Too many requests. Please try again in {retry_after} seconds.",
                        status=429,
                    )
                resp["Retry-After"] = str(retry_after)
                return resp
            return view_func(request, *args, **kwargs)

        return wrapper

    return decorator


def _canonical_lockout_subject(identifier: str) -> str:
    s = normalize_username(identifier)
    if "@" in s:
        return normalize_email(s)
    phone = normalize_phone(s)
    if phone and not phone.startswith("g_") and len(phone) >= 10 and any(c.isdigit() for c in s):
        return phone
    return s.lower()


LOGIN_FAIL_LIMIT = 5
LOGIN_FAIL_WINDOW_SECONDS = 15 * 60


def check_identifier_lockout(identifier: str) -> Tuple[bool, int]:
    """
    Check if identifier has exceeded 5 failed login attempts in 15 minutes.
    Returns (is_locked, retry_after_seconds).
    """
    subj = _canonical_lockout_subject(identifier)
    if not subj:
        return False, 0
    key = f"login_fail:{_hash_key(subj)}"
    exp_key = f"login_fail_exp:{_hash_key(subj)}"
    count = cache.get(key, 0)
    if count >= LOGIN_FAIL_LIMIT:
        exp_ts = cache.get(exp_key)
        retry_after = max(1, int(exp_ts - time.time())) if exp_ts else LOGIN_FAIL_WINDOW_SECONDS
        return True, retry_after
    return False, 0


def record_failed_login(identifier: str) -> Tuple[int, int]:
    """
    Increment failed login counter for identifier (15 min window).
    Returns (new_count, retry_after_seconds).
    """
    subj = _canonical_lockout_subject(identifier)
    if not subj:
        return 0, 0
    h = _hash_key(subj)
    key = f"login_fail:{h}"
    exp_key = f"login_fail_exp:{h}"

    now = time.time()
    if cache.add(key, 1, timeout=LOGIN_FAIL_WINDOW_SECONDS):
        cache.set(exp_key, now + LOGIN_FAIL_WINDOW_SECONDS, timeout=LOGIN_FAIL_WINDOW_SECONDS)
        logger.warning("Failed login recorded attempt=1")
        return 1, LOGIN_FAIL_WINDOW_SECONDS

    try:
        count = cache.incr(key)
    except ValueError:
        cache.set(key, 1, timeout=LOGIN_FAIL_WINDOW_SECONDS)
        cache.set(exp_key, now + LOGIN_FAIL_WINDOW_SECONDS, timeout=LOGIN_FAIL_WINDOW_SECONDS)
        logger.warning("Failed login recorded attempt=1")
        return 1, LOGIN_FAIL_WINDOW_SECONDS

    exp_ts = cache.get(exp_key) or (now + LOGIN_FAIL_WINDOW_SECONDS)
    retry_after = max(1, int(exp_ts - now))
    logger.warning("Failed login recorded attempt=%s", count)
    return count, retry_after


def clear_failed_login(identifier: str) -> None:
    subj = _canonical_lockout_subject(identifier)
    if not subj:
        return
    h = _hash_key(subj)
    cache.delete(f"login_fail:{h}")
    cache.delete(f"login_fail_exp:{h}")
