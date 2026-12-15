"""SQL/Python financial analytics for WhatsApp bot (source of truth for all numbers)."""

from __future__ import annotations

import calendar
from datetime import date, datetime
from zoneinfo import ZoneInfo

from django.db.models import Sum

from .persona import format_date_human, format_inr

IST = ZoneInfo("Asia/Kolkata")


def get_ist_today() -> date:
    return datetime.now(IST).date()


def compute_user_facts(user, today: date | None = None, cat_icons: dict | None = None) -> dict:
    """Compute all monthly, daily, category, and recent-expense facts from SQL (is_deleted=False)."""
    from tracker.models import Expense

    if today is None:
        today = get_ist_today()
    icons = cat_icons or {}

    profile = getattr(user, "profile", None)
    raw_budget = getattr(profile, "monthly_budget", None)
    budget = float(raw_budget) if raw_budget is not None else 20000.0
    first_day = today.replace(day=1)
    days_in_month = calendar.monthrange(today.year, today.month)[1]
    days_left = max(1, (days_in_month - today.day) + 1)

    month_qs = Expense.objects.filter(user=user, is_deleted=False, date__gte=first_day, date__lte=today)
    spent = float(month_qs.aggregate(total=Sum("amount"))["total"] or 0)
    remaining = max(0.0, budget - spent)
    daily_safe = round(remaining / days_left, 2) if remaining > 0 else 0.0

    today_qs = Expense.objects.filter(user=user, is_deleted=False, date=today).order_by("-id")
    today_spent = float(today_qs.aggregate(total=Sum("amount"))["total"] or 0)

    cat_rows = list(
        month_qs.values("category").annotate(total=Sum("amount")).order_by("-total")[:5]
    )
    top_categories = (
        ", ".join(f"{r['category'].title()} {format_inr(float(r['total']), decimals=0)}" for r in cat_rows)
        if cat_rows
        else "None"
    )

    recent_rows = list(
        Expense.objects.filter(user=user, is_deleted=False)
        .order_by("-date", "-id")
        .values_list("date", "category", "amount", "description")[:5]
    )
    recent_str = (
        "; ".join(
            f"{format_date_human(dt)}: {format_inr(float(amt), decimals=0)} {desc or cat}"
            for dt, cat, amt, desc in recent_rows
        )
        if recent_rows
        else "None"
    )

    pct_used = round((spent / budget) * 100, 1) if budget > 0 else 0.0

    return {
        "today": today.strftime("%Y-%m-%d"),
        "month_name": today.strftime("%B %Y"),
        "budget": budget,
        "spent": spent,
        "remaining": remaining,
        "days_left": days_left,
        "daily_safe": daily_safe,
        "today_spent": today_spent,
        "pct_used": pct_used,
        "top_categories": top_categories,
        "cat_rows": [
            {
                "category": r["category"],
                "total": float(r["total"]),
                "icon": icons.get(r["category"], "📦"),
            }
            for r in cat_rows
        ],
        "recent": recent_str,
    }


def query_range_summary(user, start_date: date, end_date: date, category: str | None = None, cat_icons: dict | None = None) -> dict:
    """Compute exact SQL spending summary for an arbitrary date range and optional category."""
    from tracker.models import Expense

    icons = cat_icons or {}
    qs = Expense.objects.filter(user=user, is_deleted=False, date__range=(start_date, end_date))
    if category:
        qs = qs.filter(category__iexact=category)

    total = float(qs.aggregate(total=Sum("amount"))["total"] or 0)
    count = qs.count()
    cat_rows = list(qs.values("category").annotate(total=Sum("amount")).order_by("-total")[:6])
    recent_items = list(qs.order_by("-date", "-id").values("id", "amount", "category", "description", "date")[:8])

    return {
        "total": total,
        "count": count,
        "category": category,
        "categories": [
            {
                "category": r["category"],
                "total": float(r["total"]),
                "icon": icons.get(r["category"], "📦"),
            }
            for r in cat_rows
        ],
        "items": [
            {
                "id": it["id"],
                "amount": float(it["amount"]),
                "category": it["category"],
                "icon": icons.get(it["category"], "📦"),
                "description": it["description"] or it["category"].title(),
                "date": str(it["date"]),
            }
            for it in recent_items
        ],
    }
