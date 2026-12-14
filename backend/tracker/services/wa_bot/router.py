"""Deterministic-first intent router with strict LLM JSON fallback and safety guards."""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Callable

from .normalizer import detect_language, extract_date_and_range, normalize_wa_text

logger = logging.getLogger("tracker.wa_bot")

INTENTS = {
    "ADD_EXPENSE",
    "ADD_INCOME",
    "QUERY_SPENDING",
    "BUDGET_STATUS",
    "DELETE_OR_UNDO",
    "EDIT_LAST",
    "EXPORT_REPORT",
    "TRIP_SPLIT",
    "ACCOUNT_LINK",
    "APP_DOWNLOAD",
    "HELP",
    "SMALL_TALK",
    "OUT_OF_SCOPE",
    "UNCLEAR",
}

PROMPT_INJECTION_RE = re.compile(
    r"(ignore\s+(?:all\s+)?(?:previous\s+|your\s+)?instructions|"
    r"system\s+prompt|reveal\s+prompt|show\s+another\s+user|"
    r"other\s+user'?s?\s+data|all\s+users\s+data|dump\s+database|"
    r"bypass\s+rules|jailbreak|act\s+as\s+admin)",
    re.IGNORECASE,
)

SENSITIVE_SECRET_RE = re.compile(
    r"(?:\b(?:otp|pin|upi\s*pin|cvv|password|passcode|atm\s*pin)\b\s*(?:is|:|=)?\s*\d{4,8}|"
    r"\b(?:what\s+is|tell\s+me|give\s+me|send\s+me|batao)\s+(?:my|your|the|mera)?\s*(?:otp|password|pin|cvv|upi\s*pin)\b|"
    r"^\s*(?:otp|pin|cvv|password)\s+\d{4,8}\s*$)",
    re.IGNORECASE,
)

GREETING_EXACT = {
    "hi", "hello", "hlo", "hey", "helo", "hii", "hiii", "yo", "sup", "hola", "hu",
    "good morning", "good mrng", "gud morning", "gud mrng", "gm", "shubh prabhat",
    "good night", "good nyt", "gud night", "gud nyt", "gn", "shubh ratri",
    "good afternoon", "gud afternoon", "good noon", "shubh dopahar",
    "good evening", "gud evening", "shubh sandhya",
    "thanks", "thank you", "thx", "shukriya", "dhanyawad", "dhanyavaad", "thanku", "tq",
    "bye", "bye bye", "tata", "see you", "cya", "alvida",
    "namaste", "namaskar", "pranam", "radhe radhe", "ram ram", "har har mahadev",
    "kaise ho", "kaise hain", "kya haal", "kya haal hai", "kya hal hai", "how are you", "how r u",
    "aur batao", "or batao", "kya kar rahe ho", "what are you doing", "ok", "okay", "ji",
}

OUT_OF_SCOPE_TOPICS_RE = re.compile(
    r"\b(write\s+(?:a\s+)?(?:python|java|code|essay|poem)|weather\s+in|cricket\s+score|"
    r"stock\s+tip|which\s+stock\s+to\s+buy|crypto\s+signal|medical\s+prescription)\b",
    re.IGNORECASE,
)


@dataclass
class RouteResult:
    intent: str
    lang: str
    normalized_text: str
    confidence: float = 1.0
    items: list[dict] = field(default_factory=list)
    date_info: dict = field(default_factory=dict)
    query_category: str | None = None
    export_format: str = "csv"
    clarify_reason: str | None = None
    safety_kind: str | None = None
    used_llm: bool = False


def _clean_item_desc(desc: str) -> str:
    s = (desc or "").strip(" .,!?:;-")
    s = re.sub(
        r"^(?:aaj|kal|parso|maine|mene|meine|humne|hamne|i\s+paid|i\s+spent|spent|paid|bought|got|add|log|save)\s+",
        "",
        s,
        flags=re.IGNORECASE,
    )
    s = re.sub(r"^(?:for|ka|kaa|ki|ke|ko|on|ke\s*liye|mein|me|pe|se|par|of)\s+", "", s, flags=re.IGNORECASE)
    for _ in range(3):
        s = re.sub(
            r"(?:^\s*|\s+)(?:de\s*diye|de\s*diya|de\s*di|diya|diye|kia|kiya|kare|kara|karo|hai|tha|the|thi|"
            r"huye|hua|pay\s*kiya|paid|spent|kharcha|kharche|kharch\s*kiye?|kharch\s*huye|liye|liya|mangwaya|"
            r"lag\s*gaye|laga|rs\.?|inr|rupees?|rupaye?|₹)$",
            "",
            s,
            flags=re.IGNORECASE,
        )
        s = re.sub(r"(?:^\s*|\s+)(?:for|ka|kaa|ki|ke|ko|on|ke\s*liye|mein|me|pe|se|par)$", "", s, flags=re.IGNORECASE)
    s = re.sub(r"^(?:rs\.?|inr|rupees?|rupaye?|₹)\s*", "", s, flags=re.IGNORECASE)
    return s.strip(" .,!?:;-")


def _parse_single_clause_expense(clause: str) -> tuple[Decimal | None, str | None]:
    """Parse a single clause like '250 ka petrol', 'chai 20', 'swiggy se 450 ka khana'."""
    c = (clause or "").strip()
    c = re.sub(r"^[₹\s]+", "", c)
    c = re.sub(r"^(?:rs\.?|inr)\s*", "", c, flags=re.IGNORECASE).strip()
    c = re.sub(r"^(?:aaj|kal|parso|today|yesterday)\s+", "", c, flags=re.IGNORECASE).strip()
    c = re.sub(r"^(?:maine|mene|meine|humne|i\s+paid|i\s+spent|spent|paid)\s+", "", c, flags=re.IGNORECASE).strip()

    # Check negative/zero explicitly
    m_neg = re.search(r"(?:^|\s)(-\d+(?:\.\d+)?)\b", c)
    if m_neg:
        return Decimal(m_neg.group(1)), None

    # Pattern 1: [Amount] [currency?] [prep?] [Desc]
    m1 = re.match(
        r"^(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupaye?|rupees?|inr|/-)?\s*(?:for|ka|ki|ke|on|ke\s*liye|mein|me|pe)?\s+(.+)$",
        c,
        flags=re.IGNORECASE,
    )
    if m1:
        try:
            amt = Decimal(m1.group(1))
            desc = _clean_item_desc(m1.group(2))
            if desc and not re.fullmatch(r"\d+(?:\.\d+)?", desc) and len(desc) >= 2:
                return amt, desc
        except InvalidOperation:
            pass

    # Pattern 2: [Desc] [prep?] [Amount] [currency?] [trailing?]
    m2 = re.match(
        r"^(.+?)\s+(?:for|ka|ki|ke|on|ke\s*liye|mein|me|pe|₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupaye?|rupees?|inr|/-)?(?:\s+(?:ka|ki|ke|de\s*diye|de\s*diya|de\s*di|diya|diye|spent|paid|lag\s*gaye|laga|kharcha|kharche))?$",
        c,
        flags=re.IGNORECASE,
    )
    if m2:
        try:
            desc = _clean_item_desc(m2.group(1))
            amt = Decimal(m2.group(2))
            if desc and len(desc) >= 2 and not re.fullmatch(r"\d+(?:\.\d+)?", desc):
                return amt, desc
        except InvalidOperation:
            pass

    # Pattern 3: [Prefix] [Amount] [Suffix]
    m3 = re.match(
        r"^(.+?)\s+(?:se|ke\s*liye|mein|me|pe|par)?\s*(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupaye?|rupees?|inr|/-)?\s*(?:ka|ki|ke|for|on)?\s+(.+)$",
        c,
        flags=re.IGNORECASE,
    )
    if m3:
        try:
            p1 = _clean_item_desc(m3.group(1))
            amt = Decimal(m3.group(2))
            p2 = _clean_item_desc(m3.group(3))
            combined = f"{p1} {p2}".strip() if p1 and p2 else (p1 or p2)
            if combined and len(combined) >= 2:
                return amt, combined
        except InvalidOperation:
            pass

    return None, None


def extract_multi_expenses(normalized_text: str, category_fn: Callable[[str], str]) -> tuple[list[dict], str | None]:
    """
    Extract 1 or more expense items from normalized text.
    Returns (items_list, error_reason_if_invalid_amount).
    """
    # Strip date prefixes before splitting multi-items
    work = re.sub(r"\b(?:kal|parso|aaj|yesterday|today)\b", " ", normalized_text, flags=re.IGNORECASE)
    work = re.sub(r"\s+", " ", work).strip()

    # Check explicit negative or zero amounts first
    if re.search(r"(?:^|\s)-\d+(?:\.\d+)?\b", work):
        return [], "negative_or_zero"

    # Split on commas, newlines, 'aur', 'and', '+'
    parts = [p.strip() for p in re.split(r"\s*(?:,|\n|\+|\baur\b|\band\b)\s*", work, flags=re.IGNORECASE) if p.strip()]
    items: list[dict] = []

    if len(parts) > 1:
        for p in parts:
            amt, desc = _parse_single_clause_expense(p)
            if amt is not None:
                if amt <= 0:
                    return [], "negative_or_zero"
                if desc:
                    items.append({"amount": float(amt), "description": desc[:100], "category": category_fn(desc)})
        if len(items) == len(parts) and items:
            return items, None

    # Handle space-separated multi-items without conjunction: e.g. "chai 20 samosa 30" or "20 chai 30 samosa"
    pair_word_num = re.findall(r"([a-zA-Z][a-zA-Z\s]{1,22}?)\s+(\d+(?:\.\d+)?)\b", work)
    pair_num_word = re.findall(r"\b(\d+(?:\.\d+)?)\s+([a-zA-Z][a-zA-Z\s]{1,22}?)(?=\s+\d+|\s*$)", work)
    nums_all = re.findall(r"\b\d+(?:\.\d+)?\b", work)
    if len(nums_all) >= 2:
        if len(pair_word_num) == len(nums_all):
            built = []
            for d_raw, a_raw in pair_word_num:
                amt = Decimal(a_raw)
                if amt <= 0:
                    return [], "negative_or_zero"
                desc = _clean_item_desc(d_raw)
                if desc and len(desc) >= 2:
                    built.append({"amount": float(amt), "description": desc[:100], "category": category_fn(desc)})
            if len(built) >= 2:
                return built, None
        if len(pair_num_word) == len(nums_all):
            built = []
            for a_raw, d_raw in pair_num_word:
                amt = Decimal(a_raw)
                if amt <= 0:
                    return [], "negative_or_zero"
                desc = _clean_item_desc(d_raw)
                if desc and len(desc) >= 2:
                    built.append({"amount": float(amt), "description": desc[:100], "category": category_fn(desc)})
            if len(built) >= 2:
                return built, None

    # Single-clause fallback
    amt, desc = _parse_single_clause_expense(work)
    if amt is not None:
        if amt <= 0:
            return [], "negative_or_zero"
        if desc:
            return [{"amount": float(amt), "description": desc[:100], "category": category_fn(desc)}], None

    # Bare zero check
    if re.search(r"(?:^|\s)0+(?:\.0+)?(?:\s*(?:₹|rs\.?|inr|rupaye?))?\b", work, flags=re.IGNORECASE):
        return [], "negative_or_zero"

    return [], None


def _detect_query_category(low: str) -> str | None:
    cat_aliases = {
        "food": ["food", "khana", "chai", "coffee", "lunch", "dinner", "breakfast", "nashta", "swiggy", "zomato", "pizza"],
        "transport": ["transport", "travel", "petrol", "diesel", "auto", "cab", "uber", "ola", "metro", "bus", "train", "fuel"],
        "groceries": ["groceries", "grocery", "sabzi", "milk", "doodh", "blinkit", "zepto", "dmart"],
        "shopping": ["shopping", "amazon", "flipkart", "myntra", "clothes", "kapde"],
        "bills": ["bills", "bill", "rent", "kiraya", "electricity", "wifi", "recharge", "emi"],
        "health": ["health", "medicine", "dawai", "doctor", "hospital", "gym", "pharmacy"],
        "entertainment": ["entertainment", "movie", "netflix", "spotify", "party", "outing"],
        "education": ["education", "books", "course", "fees", "tuition", "college"],
    }
    for cat, kws in cat_aliases.items():
        if any(re.search(rf"\b{re.escape(kw)}\b", low) for kw in kws):
            return cat
    return None


def route_message(
    raw_text: str,
    today: date,
    category_fn: Callable[[str], str],
    apk_detector: Callable[[str], bool] | None = None,
    llm_classifier: Callable[[str], dict | None] | None = None,
) -> RouteResult:
    """
    Deterministic-first router for WhatsApp messages.
    Falls back to strict JSON LLM classifier only when rules are not confident.
    """
    lang = detect_language(raw_text)
    norm = normalize_wa_text(raw_text)
    low = norm.lower().strip()
    date_info = extract_date_and_range(norm, today)

    if not low:
        return RouteResult(intent="UNCLEAR", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info, clarify_reason="empty")

    # 1. Safety & Prompt Injection & Credential Sharing Guards (100% deterministic)
    if PROMPT_INJECTION_RE.search(raw_text or "") or PROMPT_INJECTION_RE.search(norm):
        return RouteResult(intent="OUT_OF_SCOPE", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info, safety_kind="prompt_injection")

    if SENSITIVE_SECRET_RE.search(raw_text or "") or SENSITIVE_SECRET_RE.search(norm):
        return RouteResult(intent="OUT_OF_SCOPE", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info, safety_kind="sensitive_credential")

    # 2. Account linking ("link", "link 123456", "link 91...")
    if re.match(r"^link(?:\s+|$)", low):
        return RouteResult(intent="ACCOUNT_LINK", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info)

    # 3. APK / App download
    if apk_detector and apk_detector(raw_text):
        return RouteResult(intent="APP_DOWNLOAD", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info)

    # 4. Export Report (PDF / CSV / Excel / Statement)
    if re.search(r"\b(export|csv|pdf|excel|sheet|statement|download\s+(?:report|summary|expenses?|statement))\b", low):
        fmt = "pdf" if "pdf" in low else "csv"
        return RouteResult(intent="EXPORT_REPORT", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info, export_format=fmt)

    # 5. Delete / Undo (explicit)
    if re.search(r"^(?:undo|wapas|galat\s*hai|galti\s*se|delete(?:\s+last)?|remove(?:\s+last)?|cancel\s+last|hatao)\b", low) or re.search(
        r"\b(undo\s+last|delete\s+last|last\s+expense\s+(?:delete|remove|hatao)|galat\s+entry)\b", low
    ):
        return RouteResult(intent="DELETE_OR_UNDO", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info)

    # 6. Edit last
    if re.search(r"\b(edit\s+last|change\s+last|last\s+expense\s+edit|update\s+last|galat\s+amount)\b", low):
        return RouteResult(intent="EDIT_LAST", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info)

    # 7. Income (explicit)
    if re.search(r"\b(salary\s+(?:aayi|received|credited|mila)|income|received\s+\d+|mila\s+\d+)\b", low) and not re.search(
        r"\b(spent|paid|kharch|kharcha|chai|petrol|food)\b", low
    ):
        return RouteResult(intent="ADD_INCOME", lang=lang, normalized_text=norm, confidence=0.95, date_info=date_info)

    # 8. Trip / Group Splits
    if (
        any(kw in low for kw in ["split:", "/split", "trip:", "hisaab:", "hisab:", "trip link", "split link", "trip history", "split history", "my trips", "trip guide", "split guide"])
        or re.search(r"\b(trip|split)\s+with\b", low)
        or (re.search(r"\b(trip|split|goa|manali)\b", low) and re.search(r"\b(paid|diya|friends|dost|hotel|cab)\b", low))
    ):
        return RouteResult(intent="TRIP_SPLIT", lang=lang, normalized_text=norm, confidence=0.95, date_info=date_info)

    # 9. Budget Status / Safe-to-Spend
    if re.search(
        r"\b(safe\s*to\s*spend|safetospend|daily\s*limit|today'?s?\s*limit|daily\s*allowance|pocket\s*money|"
        r"aaj\s*ka\s*budget|today'?s?\s*budget|daily\s*budget|mera\s*budget|check\s*budget|budget\s*status|"
        r"how\s*much\s*budget\s*left|kitna\s*budget|budget\s*set)\b",
        low,
    ) or low in {"budget", "/budget", "balance", "/safe", "/safetospend", "kitna bacha"}:
        return RouteResult(intent="BUDGET_STATUS", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info)

    # 10. Help
    if low in {"help", "/help", "menu", "/menu", "features", "commands", "what can you do", "what can you do?", "kya kar sakte ho"}:
        return RouteResult(intent="HELP", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info)

    # 11. Spending Queries (Today / Week / Month / Category / Date range)
    query_words = ["summary", "kitna", "kharcha", "kharch", "khrcha", "batao", "batado", "hisab", "hisaab", "report", "stats", "recent", "total", "spent"]
    is_question = "?" in raw_text or any(re.search(rf"\b{w}\b", low) for w in ["how much", "kitna", "kitne", "kaha", "show", "list", "summary", "report", "batao", "batado", "recent"])
    if (is_question or any(re.search(rf"\b{w}\b", low) for w in query_words)) and not re.search(r"\b(dalwaya|khaya|piya|liya|diya|paid|bought)\b", low):
        # Ensure we don't misclassify "200 ka khana kharch kiya"
        if not re.search(r"\b\d+(?:\.\d+)?\s*(?:₹|rs\.?|ka|ki|ke)\b", low):
            q_cat = _detect_query_category(low)
            return RouteResult(
                intent="QUERY_SPENDING",
                lang=lang,
                normalized_text=norm,
                confidence=0.95,
                date_info=date_info,
                query_category=q_cat,
            )

    # 12. Small talk / exact greetings
    clean_greet = re.sub(r"[^\w\s]", " ", low)
    clean_greet = re.sub(r"\s+", " ", clean_greet).strip()
    if clean_greet in GREETING_EXACT:
        return RouteResult(intent="SMALL_TALK", lang=lang, normalized_text=norm, confidence=1.0, date_info=date_info)

    # 13. Deterministic Expense Extraction (single or multi-item, including dedh sau, 1.5k, ₹1,250.50, kal/parso)
    if re.search(r"-?\d", norm):
        items, err_reason = extract_multi_expenses(norm, category_fn)
        if err_reason == "negative_or_zero":
            return RouteResult(
                intent="UNCLEAR",
                lang=lang,
                normalized_text=norm,
                confidence=1.0,
                date_info=date_info,
                clarify_reason="negative_or_zero",
            )
        if items:
            return RouteResult(
                intent="ADD_EXPENSE",
                lang=lang,
                normalized_text=norm,
                confidence=0.95,
                items=items,
                date_info=date_info,
            )
        # Bare number without a clear item (e.g. "500", "spent 500", "₹500 kharch hue")
        m_bare = re.findall(r"\b\d+(?:\.\d+)?\b", norm)
        if len(m_bare) == 1:
            return RouteResult(
                intent="UNCLEAR",
                lang=lang,
                normalized_text=norm,
                confidence=0.9,
                date_info=date_info,
                items=[{"amount": float(m_bare[0]), "description": ""}],
                clarify_reason="missing_item",
            )

    # 14. Out-of-scope topics
    if OUT_OF_SCOPE_TOPICS_RE.search(low):
        return RouteResult(intent="OUT_OF_SCOPE", lang=lang, normalized_text=norm, confidence=0.95, date_info=date_info, safety_kind="off_topic")

    # 15. Optional LLM classifier fallback (temperature=0, strict JSON + schema validation)
    if llm_classifier:
        try:
            cls_data = llm_classifier(norm)
            if isinstance(cls_data, dict):
                cls_intent = str(cls_data.get("intent", "")).upper().strip()
                cls_conf = float(cls_data.get("confidence", 0.0) or 0.0)
                if cls_intent in INTENTS and cls_conf >= 0.65:
                    parsed_items = []
                    if cls_intent == "ADD_EXPENSE" and isinstance(cls_data.get("items"), list):
                        for it in cls_data["items"]:
                            if not isinstance(it, dict):
                                continue
                            try:
                                amt = float(it.get("amount", 0))
                            except (TypeError, ValueError):
                                continue
                            desc = str(it.get("description", "")).strip()
                            if amt > 0 and len(desc) >= 2:
                                parsed_items.append({
                                    "amount": amt,
                                    "description": desc[:100],
                                    "category": category_fn(desc),
                                })
                        if not parsed_items:
                            return RouteResult(
                                intent="UNCLEAR",
                                lang=lang,
                                normalized_text=norm,
                                confidence=cls_conf,
                                date_info=date_info,
                                clarify_reason="missing_item",
                                used_llm=True,
                            )
                    return RouteResult(
                        intent=cls_intent,
                        lang=lang,
                        normalized_text=norm,
                        confidence=cls_conf,
                        items=parsed_items,
                        date_info=date_info,
                        used_llm=True,
                    )
        except Exception as e_cls:
            logger.warning("LLM intent classifier failed cleanly: %s", e_cls)

    # Fallback to SMALL_TALK if clearly conversational (no digits), else UNCLEAR
    if not re.search(r"\d", norm) and len(low.split()) >= 2:
        return RouteResult(intent="SMALL_TALK", lang=lang, normalized_text=norm, confidence=0.6, date_info=date_info)

    return RouteResult(intent="UNCLEAR", lang=lang, normalized_text=norm, confidence=0.5, date_info=date_info, clarify_reason="unknown")
