"""Text, number-word, Devanagari, language, and date normalization for WhatsApp bot."""

from __future__ import annotations

import calendar
import re
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

# Map common Devanagari Hindi terms to canonical Hinglish tokens so downstream
# parsers work identically for Devanagari, Hinglish, and English inputs.
DEVANAGARI_WORD_MAP = [
    (r"डेढ़\s*ह[जज़]ार", "1500"),
    (r"ढाई\s*ह[जज़]ार", "2500"),
    (r"डेढ़\s*सौ", "150"),
    (r"ढाई\s*सौ", "250"),
    (r"साढ़े\s*तीन\s*सौ", "350"),
    (r"एक\s*ह[जज़]ार", "1000"),
    (r"दो\s*ह[जज़]ार", "2000"),
    (r"तीन\s*ह[जज़]ार", "3000"),
    (r"पा[ंँ]च\s*ह[जज़]ार", "5000"),
    (r"दस\s*ह[जज़]ार", "10000"),
    (r"एक\s*सौ", "100"),
    (r"दो\s*सौ", "200"),
    (r"तीन\s*सौ", "300"),
    (r"चार\s*सौ", "400"),
    (r"पा[ंँ]च\s*सौ", "500"),
    (r"छ[हः]?\s*सौ", "600"),
    (r"सात\s*सौ", "700"),
    (r"आठ\s*सौ", "800"),
    (r"नौ\s*सौ", "900"),
    (r"पचास", "50"),
    (r"बीस", "20"),
    (r"तीस", "30"),
    (r"चालीस", "40"),
    (r"पच्चीस", "25"),
    (r"पंद्रह", "15"),
    (r"सौ", "100"),
    (r"ह[जज़]ार", "1000"),
    (r"पिछले\s*हफ्ते", "pichle hafte"),
    (r"इस\s*हफ्ते", "is hafte"),
    (r"पिछले\s*महीने", "pichle mahine"),
    (r"इस\s*महीने", "is mahine"),
    (r"तारीख\s*से", "tarikh se"),
    (r"परसों", "parso"),
    (r"कल", "kal"),
    (r"आज", "aaj"),
    (r"रुपये|रुपए|रु\.?", "rs"),
    (r"खर्चा|खर्च|खर्चे", "kharcha"),
    (r"बजट", "budget"),
    (r"हिसाब|सारांश|रिपोर्ट", "summary"),
    (r"कितना", "kitna"),
    (r"बचा", "bacha"),
    (r"हटाओ|डिलीट|मिटाओ", "delete"),
    (r"वापस|अंडू|गलत\s*है", "undo"),
    (r"चाय", "chai"),
    (r"कॉफी|कॉफ़ी", "coffee"),
    (r"समोसा", "samosa"),
    (r"पेट्रोल", "petrol"),
    (r"ऑटो", "auto"),
    (r"किराया", "rent"),
    (r"सब्जी|सब्ज़ी", "sabzi"),
    (r"दूध", "milk"),
    (r"दवाई|दवा", "medicine"),
    (r"खाना", "khana"),
    (r"नाश्ता", "nashta"),
    (r"मदद|सहायता", "help"),
    (r"कमाई|सैलरी|वेतन", "salary"),
]

ROMAN_COMPOUND_NUMBERS = [
    (r"\b(?:saade|sade)\s+teen\s+sau\b", "350"),
    (r"\b(?:saade|sade)\s+char\s+sau\b", "450"),
    (r"\b(?:saade|sade)\s+paanch\s+sau\b", "550"),
    (r"\bdedh\s+hazaar\b|\bdedh\s+hazar\b", "1500"),
    (r"\bdhai\s+hazaar\b|\bdhai\s+hazar\b", "2500"),
    (r"\bdedh\s+sau\b|\bderh\s+sau\b", "150"),
    (r"\bdhai\s+sau\b", "250"),
    (r"\bek\s+hazaar\b|\bek\s+hazar\b", "1000"),
    (r"\bdo\s+hazaar\b|\bdo\s+hazar\b", "2000"),
    (r"\bteen\s+hazaar\b|\bteen\s+hazar\b", "3000"),
    (r"\bchar\s+hazaar\b|\bchar\s+hazar\b", "4000"),
    (r"\b(?:paanch|panch)\s+hazaar\b|\b(?:paanch|panch)\s+hazar\b", "5000"),
    (r"\bdas\s+hazaar\b|\bdas\s+hazar\b", "10000"),
    (r"\bgyarah\s+sau\b", "1100"),
    (r"\bbarah\s+sau\b", "1200"),
    (r"\bpandrah\s+sau\b", "1500"),
    (r"\bek\s+sau\b", "100"),
    (r"\bdo\s+sau\b", "200"),
    (r"\bteen\s+sau\b", "300"),
    (r"\bchar\s+sau\b", "400"),
    (r"\b(?:paanch|panch)\s+sau\b", "500"),
    (r"\b(?:chhe|che)\s+sau\b", "600"),
    (r"\bsaat\s+sau\b", "700"),
    (r"\baath\s+sau\b", "800"),
    (r"\bnau\s+sau\b", "900"),
]

ROMAN_SINGLE_NUMBERS = {
    "pachas": "50",
    "pachaas": "50",
    "bees": "20",
    "tees": "30",
    "chalis": "40",
    "chaalis": "40",
    "pachees": "25",
    "pachis": "25",
    "pandrah": "15",
    "gyarah": "11",
    "barah": "12",
    "sattar": "70",
    "assi": "80",
    "nabbe": "90",
    "sau": "100",
    "hazaar": "1000",
    "hazar": "1000",
}

HINGLISH_MARKERS = {
    "aaj", "kal", "parso", "kitna", "kharcha", "kharche", "kharch", "bacha", "hisab",
    "hisaab", "batao", "batado", "btao", "bhai", "dost", "aur", "ka", "ki", "ke",
    "se", "me", "mein", "pe", "par", "diya", "diye", "liya", "liye", "karo", "kru",
    "karu", "nahi", "nhi", "kya", "kaise", "hai", "hain", "hua", "huye", "galat",
    "wapas", "hatao", "mahine", "hafte", "tarikh", "rupaye", "rupai", "chai",
    "samosa", "sabzi", "khana", "nashta", "pichle", "purana", "dedh", "dhai",
    "hazaar", "hazar", "sau", "aap", "mera", "meri", "mere", "maine", "mene",
}

MONTHS_MAP = {
    "january": 1, "jan": 1,
    "february": 2, "feb": 2,
    "march": 3, "mar": 3,
    "april": 4, "apr": 4,
    "may": 5,
    "june": 6, "jun": 6,
    "july": 7, "jul": 7,
    "august": 8, "aug": 8,
    "september": 9, "sep": 9, "sept": 9,
    "october": 10, "oct": 10,
    "november": 11, "nov": 11,
    "december": 12, "dec": 12,
}


def detect_language(raw_text: str) -> str:
    """Return 'hi' (Devanagari), 'hinglish', or 'en'."""
    text = (raw_text or "").strip()
    if not text:
        return "en"
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    tokens = set(re.findall(r"[a-zA-Z]+", text.lower()))
    if tokens & HINGLISH_MARKERS:
        return "hinglish"
    return "en"


def _expand_k_suffix(match: re.Match) -> str:
    num_str = match.group(1)
    try:
        val = Decimal(num_str) * Decimal("1000")
        if val == val.to_integral_value():
            return str(int(val))
        return str(val.normalize())
    except InvalidOperation:
        return match.group(0)


def normalize_wa_text(raw_text: str) -> str:
    """Normalize Devanagari digits/words, commas in numbers, k-suffixes, and number words."""
    if not raw_text:
        return ""
    s = str(raw_text).translate(DEVANAGARI_DIGITS).strip()

    # Replace Devanagari words before Roman normalization
    for pat, repl in DEVANAGARI_WORD_MAP:
        s = re.sub(pat, f" {repl} ", s)

    # Collapse Indian/international commas inside numbers: ₹1,250.50 -> ₹1250.50
    s = re.sub(r"(?<=\d),(?=\d)", "", s)

    # Expand 1.5k / 2k -> 1500 / 2000 (not inside words)
    s = re.sub(r"(?<![a-zA-Z0-9.])(\d+(?:\.\d+)?)\s*[kK]\b", _expand_k_suffix, s)

    # Expand Roman compound number words
    for pat, repl in ROMAN_COMPOUND_NUMBERS:
        s = re.sub(pat, repl, s, flags=re.IGNORECASE)

    # Expand single Roman number words when standalone
    for word, val in ROMAN_SINGLE_NUMBERS.items():
        s = re.sub(rf"\b{word}\b", val, s, flags=re.IGNORECASE)

    # Normalize currency symbols to clean spacing
    s = s.replace("₹", " ₹ ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def extract_date_and_range(normalized_text: str, today: date) -> dict:
    """
    Extract an expense target_date (default today) and/or query date range.
    Returns dict with keys: target_date, start_date, end_date, label, period_kind.
    """
    low = (normalized_text or "").lower()

    # 1. Explicit day offsets for expenses or single-day queries
    if re.search(r"\b(parso|day before yesterday)\b", low):
        d = today - timedelta(days=2)
        return {"target_date": d, "start_date": d, "end_date": d, "label": d.strftime("%d %b %Y"), "period_kind": "day"}
    if re.search(r"\b(kal|yesterday)\b", low):
        d = today - timedelta(days=1)
        return {"target_date": d, "start_date": d, "end_date": d, "label": d.strftime("%d %b %Y"), "period_kind": "day"}
    if re.search(r"\b(aaj|today|today's|todays)\b", low):
        return {"target_date": today, "start_date": today, "end_date": today, "label": today.strftime("%d %b %Y"), "period_kind": "day"}

    # 2. Week ranges
    if re.search(r"\b(pichle hafte|last week|previous week|past week)\b", low):
        start_this_week = today - timedelta(days=today.weekday())
        start_prev = start_this_week - timedelta(days=7)
        end_prev = start_this_week - timedelta(days=1)
        return {"target_date": today, "start_date": start_prev, "end_date": end_prev, "label": "Last Week", "period_kind": "week"}
    if re.search(r"\b(is hafte|this week|current week|weekly|hafta|week)\b", low):
        start_this_week = today - timedelta(days=today.weekday())
        return {"target_date": today, "start_date": start_this_week, "end_date": today, "label": "This Week", "period_kind": "week"}

    # 3. "1 tarikh se" / "from 1st" / "15 tarikh se"
    m_tarikh = re.search(r"\b(\d{1,2})\s*(?:tarikh|tareekh|st|nd|rd|th)?\s*(?:se|onwards)\b", low)
    if m_tarikh:
        day_num = int(m_tarikh.group(1))
        if 1 <= day_num <= 31:
            max_day = calendar.monthrange(today.year, today.month)[1]
            clamped = min(day_num, max_day)
            start_d = today.replace(day=clamped)
            if start_d > today:
                # Previous month
                prev_end = today.replace(day=1) - timedelta(days=1)
                prev_max = calendar.monthrange(prev_end.year, prev_end.month)[1]
                start_d = prev_end.replace(day=min(day_num, prev_max))
            return {
                "target_date": today,
                "start_date": start_d,
                "end_date": today,
                "label": f"{start_d.strftime('%d %b')} - {today.strftime('%d %b %Y')}",
                "period_kind": "range",
            }

    # 4. Specific month name
    for m_name, m_num in MONTHS_MAP.items():
        if re.search(rf"\b{m_name}\b", low):
            yr = today.year - 1 if m_num > today.month else today.year
            last_day = calendar.monthrange(yr, m_num)[1]
            s_d = date(yr, m_num, 1)
            e_d = date(yr, m_num, last_day)
            return {"target_date": today, "start_date": s_d, "end_date": e_d, "label": s_d.strftime("%B %Y"), "period_kind": "month"}

    # 5. Last month / this month
    if re.search(r"\b(pichle mahine|pichla mahina|last month|previous month)\b", low):
        end_prev = today.replace(day=1) - timedelta(days=1)
        start_prev = end_prev.replace(day=1)
        return {"target_date": today, "start_date": start_prev, "end_date": end_prev, "label": start_prev.strftime("%B %Y"), "period_kind": "month"}

    # Default: current month for queries, today for expense logging
    start_month = today.replace(day=1)
    return {"target_date": today, "start_date": start_month, "end_date": today, "label": today.strftime("%B %Y"), "period_kind": "month"}
