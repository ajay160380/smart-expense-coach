import re
from typing import Any, Dict, Optional

_EMAIL_RE = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}')
_PHONE_RE = re.compile(r'(?<!\d)(?:\+?91[-\s]?)?[6-9]\d{9}(?!\d)')

_SENSITIVE_ANALYTICS_KEYS = {
    'email',
    'phone',
    'phone_number',
    'mobile',
    'password',
    'token',
    'otp',
    'ip',
    'ip_address',
    'name',
    'full_name',
    'first_name',
    'last_name',
    'username',
}


def mask_phone(raw: Optional[str]) -> str:
    s = str(raw or '').strip()
    if not s:
        return ''
    digits = re.sub(r'\D', '', s)
    if len(digits) < 4:
        return '***'
    return f"{digits[:2]}******{digits[-2:]}"


def mask_email(raw: Optional[str]) -> str:
    s = str(raw or '').strip()
    if not s or '@' not in s:
        return '***' if s else ''
    local, domain = s.split('@', 1)
    if len(local) <= 1:
        return f"*@{domain}"
    return f"{local[0]}***@{domain}"


def mask_identifier(raw: Optional[str]) -> str:
    s = str(raw or '').strip()
    if not s:
        return ''
    if '@' in s:
        return mask_email(s)
    digits = re.sub(r'\D', '', s)
    if len(digits) >= 7:
        return mask_phone(s)
    if len(s) <= 2:
        return '*' * len(s)
    return f"{s[:2]}***"


def redact_pii_for_ai(text: Optional[str], user: Any = None) -> str:
    """
    Strip emails, Indian phone numbers, and user's own name/username/email
    before sending text or OCR content to external AI providers (e.g. Groq).
    """
    if not text:
        return ''
    out = _EMAIL_RE.sub('[REDACTED_EMAIL]', str(text))
    out = _PHONE_RE.sub('[REDACTED_PHONE]', out)
    if user is not None:
        for attr in ('email', 'username', 'first_name', 'last_name'):
            val = str(getattr(user, attr, '') or '').strip()
            if len(val) >= 3:
                out = re.sub(re.escape(val), '[USER]', out, flags=re.IGNORECASE)
    return out


def scrub_analytics_properties(props: Any) -> Dict[str, Any]:
    """Remove PII keys and mask email/phone substrings inside analytics properties."""
    if not isinstance(props, dict):
        return {}
    cleaned: Dict[str, Any] = {}
    for k, v in props.items():
        key_str = str(k)
        if key_str.lower() in _SENSITIVE_ANALYTICS_KEYS:
            continue
        if isinstance(v, dict):
            cleaned[key_str] = scrub_analytics_properties(v)
        elif isinstance(v, str):
            val = _EMAIL_RE.sub('[REDACTED_EMAIL]', v)
            val = _PHONE_RE.sub('[REDACTED_PHONE]', val)
            cleaned[key_str] = val
        else:
            cleaned[key_str] = v
    return cleaned
