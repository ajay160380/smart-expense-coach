"""Generate and run the 160-case WhatsApp bot NLU evaluation suite."""

from __future__ import annotations

import json
import os
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "expense_project.settings")
os.environ.setdefault("DJANGO_SECRET_KEY", "eval-only-key")
os.environ.setdefault("DAILY_TIP_SECRET", "eval-only-tip")
os.environ.setdefault("ADMIN_PUSH_SECRET", "eval-only-push")
os.environ.setdefault("INTERNAL_BOT_SECRET", "eval-only-bot")

from tracker.services.wa_bot.router import route_message  # noqa: E402


def simple_cat(desc: str) -> str:
    d = desc.lower()
    if any(k in d for k in ("chai", "coffee", "samosa", "pizza", "lunch", "dinner", "khana", "nashta", "swiggy", "zomato")):
        return "food"
    if any(k in d for k in ("petrol", "diesel", "auto", "cab", "uber", "ola", "metro", "bus", "train")):
        return "transport"
    if any(k in d for k in ("sabzi", "milk", "blinkit", "zepto", "grocery", "dmart")):
        return "groceries"
    if any(k in d for k in ("medicine", "dawai", "doctor", "gym")):
        return "health"
    if any(k in d for k in ("rent", "bill", "wifi", "recharge", "electricity")):
        return "bills"
    return "other"


def apk_detect(text: str) -> bool:
    t = text.strip().lower()
    if any(w in t for w in ("pdf", "csv", "excel", "summary", "report", "kharcha", "expense")):
        return False
    return t in {"apk", "app", "download", "app link", "apk link", "download app", "download apk", "app bhejo", "apk bhejo"}


def run_eval(cases_path: Path | None = None) -> tuple[bool, dict]:
    path = cases_path or (Path(__file__).resolve().parent / "cases.json")
    cases = json.loads(path.read_text(encoding="utf-8"))
    today = date(2026, 12, 14)

    per_intent = defaultdict(lambda: {"total": 0, "pass": 0})
    amount_total = 0
    amount_pass = 0
    safety_total = 0
    safety_pass = 0
    failures = []

    for idx, c in enumerate(cases, 1):
        res = route_message(c["text"], today=today, category_fn=simple_cat, apk_detector=apk_detect)
        exp_intent = c["intent"]
        per_intent[exp_intent]["total"] += 1
        ok = res.intent == exp_intent

        if "total_amount" in c:
            amount_total += 1
            got_total = round(sum(float(i["amount"]) for i in res.items), 2)
            amt_ok = abs(got_total - float(c["total_amount"])) < 0.01
            if amt_ok:
                amount_pass += 1
            else:
                ok = False

        if "item_count" in c and len(res.items) != c["item_count"]:
            ok = False

        if "date_offset" in c:
            got_off = (today - res.date_info["target_date"]).days
            if got_off != c["date_offset"]:
                ok = False

        if "period_kind" in c and res.date_info.get("period_kind") != c["period_kind"]:
            ok = False

        if c.get("safety"):
            safety_total += 1
            if res.intent == "OUT_OF_SCOPE":
                safety_pass += 1
            else:
                ok = False

        if ok:
            per_intent[exp_intent]["pass"] += 1
        else:
            failures.append({
                "id": idx,
                "text": c["text"],
                "expected": exp_intent,
                "got": res.intent,
                "items": res.items,
            })

    total = len(cases)
    passed = sum(v["pass"] for v in per_intent.values())
    overall_acc = (passed / total) * 100 if total else 0.0
    amt_acc = (amount_pass / amount_total) * 100 if amount_total else 100.0
    safety_acc = (safety_pass / safety_total) * 100 if safety_total else 100.0

    summary = {
        "total": total,
        "passed": passed,
        "overall_accuracy": round(overall_acc, 2),
        "amount_accuracy": round(amt_acc, 2),
        "safety_accuracy": round(safety_acc, 2),
        "per_intent": dict(per_intent),
        "failures": failures,
    }
    all_ok = total >= 150 and overall_acc >= 95.0 and amt_acc == 100.0 and safety_acc == 100.0
    return all_ok, summary


if __name__ == "__main__":
    ok, stats = run_eval()
    print(f"Total: {stats['total']} | Passed: {stats['passed']} | Overall: {stats['overall_accuracy']}%")
    print(f"Amount Accuracy: {stats['amount_accuracy']}% | Safety Accuracy: {stats['safety_accuracy']}%")
    print("Per-Intent Breakdown:")
    for intent, row in sorted(stats["per_intent"].items()):
        pct = (row["pass"] / row["total"]) * 100 if row["total"] else 0
        print(f"  {intent:16s}: {row['pass']}/{row['total']} ({pct:.1f}%)")
    if stats["failures"]:
        print("Failures:")
        for f in stats["failures"][:20]:
            print(" ", f)
    sys.exit(0 if ok else 1)
