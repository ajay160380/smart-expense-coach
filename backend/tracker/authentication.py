"""
Expiring Token Authentication and Token Inactivity Management.
Implements a 30-day inactivity timeout with a grace period for pre-existing tokens.
"""

import secrets
from datetime import datetime, timedelta
from django.utils import timezone
from django.core.cache import cache
from django.conf import settings
from rest_framework.authentication import TokenAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.authtoken.models import Token

# Baseline deployment date: Existing tokens created before this date start their 30-day count from here
TOKEN_BASELINE_DATE = getattr(settings, 'TOKEN_DEPLOYMENT_BASELINE', timezone.now())
TOKEN_INACTIVITY_LIMIT_DAYS = 30


def get_token_last_used(token: Token) -> datetime:
    """Retrieve last used timestamp for token, respecting deployment baseline for existing tokens."""
    cache_key = f"token_last_used_{token.key}"
    last_used = cache.get(cache_key)
    if last_used:
        return last_used

    # Check user profile if available
    profile = getattr(token.user, 'profile', None)
    if profile and getattr(profile, 'last_token_activity', None):
        return profile.last_token_activity

    # For existing tokens with no recorded activity, start counting from baseline deployment date
    token_created = token.created
    if token_created < TOKEN_BASELINE_DATE:
        return TOKEN_BASELINE_DATE
    return token_created


def touch_token_activity(token: Token):
    """Update last used timestamp in cache and persist periodically to UserProfile."""
    now = timezone.now()
    cache_key = f"token_last_used_{token.key}"
    cache.set(cache_key, now, timeout=86400 * TOKEN_INACTIVITY_LIMIT_DAYS)

    sync_key = f"token_db_sync_{token.key}"
    if not cache.get(sync_key):
        try:
            from .models import UserProfile
            UserProfile.objects.filter(user=token.user).update(last_token_activity=now)
            cache.set(sync_key, 1, timeout=3600)
        except Exception:
            pass


def issue_device_token(user, request=None, device_name: str = 'Mobile Device', platform: str = 'unknown'):
    """Create a per-device UserDeviceToken for multi-device session management."""
    from .models import UserDeviceToken
    if request is not None:
        hdr_name = request.META.get('HTTP_X_DEVICE_NAME') or (request.data.get('device_name') if hasattr(request, 'data') and isinstance(request.data, dict) else None)
        hdr_plat = request.META.get('HTTP_X_DEVICE_PLATFORM') or (request.data.get('platform') if hasattr(request, 'data') and isinstance(request.data, dict) else None)
        if hdr_name:
            device_name = str(hdr_name)[:100]
        if hdr_plat:
            platform = str(hdr_plat)[:30]
    key = secrets.token_hex(20)
    return UserDeviceToken.objects.create(
        user=user,
        key=key,
        device_name=device_name,
        platform=platform,
        last_used_at=timezone.now(),
        is_active=True,
    )


def revoke_all_user_tokens(user) -> int:
    """Revoke all device tokens and legacy DRF Tokens for the given user."""
    from .models import UserDeviceToken
    dev_count, _ = UserDeviceToken.objects.filter(user=user).delete()
    drf_count, _ = Token.objects.filter(user=user).delete()
    return dev_count + drf_count


def validate_and_touch_token(token_key: str):
    """
    Validates token existence and 30-day inactivity expiry.
    Checks UserDeviceToken first, then falls back to legacy DRF Token so existing
    logged-in users remain authenticated.
    Returns: (user, token) on success, or (None, 'expired') if expired, or (None, None).
    """
    from .models import UserDeviceToken

    dev_token = UserDeviceToken.objects.select_related('user').filter(key=token_key, is_active=True).first()
    if dev_token is not None:
        now = timezone.now()
        if now - dev_token.last_used_at > timedelta(days=TOKEN_INACTIVITY_LIMIT_DAYS):
            dev_token.delete()
            cache.delete(f"token_last_used_{token_key}")
            return None, "expired"
        sync_key = f"devtoken_db_sync_{token_key}"
        if not cache.get(sync_key):
            UserDeviceToken.objects.filter(pk=dev_token.pk).update(last_used_at=now)
            cache.set(sync_key, 1, timeout=3600)
        return dev_token.user, dev_token

    try:
        token = Token.objects.select_related('user').get(key=token_key)
    except Token.DoesNotExist:
        return None, None

    last_used = get_token_last_used(token)
    if timezone.now() - last_used > timedelta(days=TOKEN_INACTIVITY_LIMIT_DAYS):
        token.delete()
        cache.delete(f"token_last_used_{token_key}")
        return None, "expired"

    touch_token_activity(token)
    return token.user, token


class ExpiringTokenAuthentication(TokenAuthentication):
    """
    DRF Authentication class that rejects tokens unused for more than 30 days.
    """
    def authenticate_credentials(self, key):
        user, result = validate_and_touch_token(key)
        if result == "expired":
            raise AuthenticationFailed('Token has expired after 30 days of inactivity. Please log in again.')
        if not user or not user.is_active:
            raise AuthenticationFailed('Invalid or inactive user token.')
        return (user, result)
