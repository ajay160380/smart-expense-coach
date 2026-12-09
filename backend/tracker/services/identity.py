"""
Single source of truth for user identity normalization and lookup.
"""

import logging
import re
from typing import Optional, Tuple, List

from django.contrib.auth.models import User
from django.core.exceptions import MultipleObjectsReturned

logger = logging.getLogger(__name__)


def normalize_phone(raw) -> str:
    """
    Convert any phone input into canonical '91XXXXXXXXXX' format.
    - Strips spaces, '+', '-', parentheses, and non-digit characters.
    - Strips leading zeros.
    - 10-digit Indian numbers are prefixed with '91'.
    - Keeps 'g_...' Google placeholder identifiers untouched.
    """
    if raw is None:
        return ""
    s = str(raw).strip()
    if not s:
        return ""
    if s.startswith("g_"):
        return s
    digits = re.sub(r"\D", "", s).lstrip("0")
    if not digits:
        return ""
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def phone_lookup_variants(raw) -> List[str]:
    """
    Return canonical phone plus legacy 10-digit / '+' variants for safe lookups.
    """
    canonical = normalize_phone(raw)
    if not canonical:
        return []
    if canonical.startswith("g_"):
        return [canonical]
    variants = [canonical]
    if canonical.startswith("91") and len(canonical) == 12:
        variants.append(canonical[2:])
    variants.append(f"+{canonical}")
    # Preserve order while deduplicating
    return list(dict.fromkeys(variants))


def normalize_email(raw) -> str:
    """Lowercase and strip an email address."""
    if raw is None:
        return ""
    return str(raw).strip().lower()


def normalize_username(raw) -> str:
    """Strip surrounding whitespace from a username."""
    if raw is None:
        return ""
    return str(raw).strip()


def find_user_by_identifier(identifier: str) -> Optional[User]:
    """
    Locate a User by username (case-insensitive), email (case-insensitive),
    or phone number (canonical '91XXXXXXXXXX' and legacy variants).
    Handles MultipleObjectsReturned explicitly and logs unexpected errors.
    """
    from tracker.models import UserProfile

    ident = normalize_username(identifier)
    if not ident:
        return None

    # 1. Username (case-insensitive)
    try:
        return User.objects.get(username__iexact=ident)
    except User.DoesNotExist:
        pass
    except MultipleObjectsReturned:
        logger.exception("Multiple users matched username__iexact=%r", ident)
        return User.objects.filter(username__iexact=ident).order_by("id").first()
    except Exception:
        logger.exception("Unexpected error during username lookup for %r", ident)

    # 2. Email (case-insensitive, non-empty)
    if "@" in ident:
        email_norm = normalize_email(ident)
        try:
            return User.objects.exclude(email="").get(email__iexact=email_norm)
        except User.DoesNotExist:
            pass
        except MultipleObjectsReturned:
            logger.exception("Multiple users matched email__iexact=%r", email_norm)
            return User.objects.exclude(email="").filter(email__iexact=email_norm).order_by("id").first()
        except Exception:
            logger.exception("Unexpected error during email lookup for %r", email_norm)

    # 3. Phone number via UserProfile
    phone_candidates = phone_lookup_variants(ident)
    if phone_candidates:
        try:
            profile = (
                UserProfile.objects
                .select_related("user")
                .filter(phone_number__in=phone_candidates)
                .order_by("id")
                .first()
            )
            if profile:
                return profile.user
        except Exception:
            logger.exception("Unexpected error during phone lookup for %r", ident)

    # 4. Fallback: email lookup even if caller omitted '@' check
    if "@" not in ident:
        email_norm = normalize_email(ident)
        try:
            return User.objects.exclude(email="").filter(email__iexact=email_norm).order_by("id").first()
        except Exception:
            logger.exception("Unexpected error during fallback email lookup for %r", email_norm)

    return None


def authenticate_identifier(
    identifier: str,
    password: Optional[str],
    request=None,
) -> Tuple[Optional[User], Optional[str]]:
    """
    Single authentication entry point for web login, API login, and PhoneAuthBackend.
    Returns (user, None) on success or (None, error_code) on failure.
    error_code is one of: 'MISSING_CREDENTIALS', 'ACCOUNT_NOT_FOUND', 'INVALID_PASSWORD'.
    """
    if not identifier or password is None or password == "":
        return None, "MISSING_CREDENTIALS"

    user = find_user_by_identifier(identifier)
    if not user:
        # Timing-safe dummy hash so non-existent lookups take comparable time
        User().set_password("timing_safety_dummy_password")
        return None, "ACCOUNT_NOT_FOUND"

    if not user.is_active or not user.check_password(password):
        return None, "INVALID_PASSWORD"

    return user, None
