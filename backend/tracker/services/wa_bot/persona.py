"""Shared PaisaMitra persona, Indian number/date formatters, and reply post-processor."""

from __future__ import annotations

import re
from datetime import date, datetime

PERSONA_NAME = "PaisaMitra"
PERSONA_DESCRIPTION = (
    "You are PaisaMitra, a calm, respectful, precise, and trustworthy personal finance assistant on WhatsApp "
    "— like a thoughtful bank relationship manager. Never use slang (no 'bhai', 'yaar', 'boss', 'bro', 'dude', 'dost'). "
    "Always address Hindi/Hinglish users respectfully with 'aap'."
)

SLANG_WORDS_RE = re.compile(r"\b(bhai|bhaiya|yaar|yar|boss|bro|dude|dost)\b", re.IGNORECASE)
EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001F5FF"
    "\U0001F600-\U0001F64F"
    "\U0001F680-\U0001F6FF"
    "\U0001F700-\U0001F77F"
    "\U0001F780-\U0001F7FF"
    "\U0001F800-\U0001F8FF"
    "\U0001F900-\U0001F9FF"
    "\U0001FA00-\U0001FAFF"
    "\u2600-\u26FF"
    "\u2700-\u27BF"
    "]+",
    flags=re.UNICODE,
)
FILLER_START_RE = re.compile(
    r"^(?:sure[!.,]*|great\s+question[!.,]*|certainly[!.,]*|of\s+course[!.,]*|"
    r"happy\s+to\s+help[!.,]*|no\s+problem[!.,]*)\s+",
    re.IGNORECASE,
)


def format_inr(amount: float | int, decimals: int | None = None) -> str:
    """Format a number in Indian numbering system with ₹ prefix (e.g. ₹1,25,000 or ₹1,25,000.50)."""
    val = float(amount or 0)
    neg = val < 0
    val = abs(val)
    if decimals is None:
        has_frac = abs(val - round(val)) >= 0.005
        decimals = 2 if has_frac else 0

    if decimals > 0:
        fixed = f"{val:.{decimals}f}"
        int_part, frac_part = fixed.split(".")
    else:
        int_part = str(int(round(val)))
        frac_part = ""

    if len(int_part) > 3:
        last3 = int_part[-3:]
        rest = int_part[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        formatted_int = ",".join(groups) + "," + last3
    else:
        formatted_int = int_part

    sign = "-" if neg else ""
    if frac_part:
        return f"{sign}₹{formatted_int}.{frac_part}"
    return f"{sign}₹{formatted_int}"


def format_date_human(d: date | str) -> str:
    """Format date as '13 Dec 2026' (never raw ISO)."""
    if isinstance(d, str):
        try:
            d = datetime.strptime(d[:10], "%Y-%m-%d").date()
        except Exception:
            return d
    return d.strftime("%-d %b %Y") if hasattr(d, "strftime") else str(d)


def count_emojis(text: str) -> int:
    count = 0
    for m in EMOJI_RE.finditer(text or ""):
        count += len(m.group(0))
    return count


def _limit_to_one_emoji(text: str) -> str:
    seen = False

    def _repl(match: re.Match) -> str:
        nonlocal seen
        if seen:
            return ""
        seen = True
        return match.group(0)[0]

    out = EMOJI_RE.sub(_repl, text)
    return re.sub(r"[ \t]{2,}", " ", out)


def polish_reply(text: str, lang: str = "en", max_lines: int = 6) -> str:
    """
    Post-process any bot or AI reply to enforce PaisaMitra style rules:
    - strip markdown headers and ** double asterisks
    - remove filler openings and slang words
    - keep at most 1 emoji per message
    - trim to max_lines
    - remove stray English filler phrases in Hindi replies
    """
    if not text:
        return ""

    s = str(text).strip()
    # Strip markdown headers (# Heading -> Heading)
    s = re.sub(r"^#{1,6}\s*", "", s, flags=re.MULTILINE)
    # Replace **bold** with WhatsApp *bold*
    s = re.sub(r"\*\*(.+?)\*\*", r"*\1*", s)
    # Remove markdown table pipes if any
    s = re.sub(r"^\s*\|[-:\s|]+\|\s*$", "", s, flags=re.MULTILINE)
    # Strip filler openings
    s = FILLER_START_RE.sub("", s).strip()
    # Replace slang words cleanly
    s = SLANG_WORDS_RE.sub("", s)
    s = re.sub(r"\s+([,!.?])", r"\1", s)
    # Normalize any Western-grouped ₹125,000 to Indian ₹1,25,000
    def _fix_rupee(m: re.Match) -> str:
        raw_num = m.group(1).replace(",", "")
        try:
            return format_inr(float(raw_num))
        except Exception:
            return m.group(0)

    s = re.sub(r"₹\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?)", _fix_rupee, s)

    # Remove stray English filler words in Hindi replies
    if lang == "hi":
        s = re.sub(r"\b(?:okay|ok|sure|sorry|hello|hi|please|thank you|thanks)\b[,!.\s]*", "", s, flags=re.IGNORECASE)

    # Limit to at most one emoji
    s = _limit_to_one_emoji(s)

    # Trim empty lines and enforce max_lines
    lines = [re.sub(r"[ \t]{2,}", " ", ln).strip() for ln in s.splitlines()]
    lines = [ln for ln in lines if ln]
    if max_lines and len(lines) > max_lines:
        lines = lines[:max_lines]

    return "\n".join(lines).strip()
