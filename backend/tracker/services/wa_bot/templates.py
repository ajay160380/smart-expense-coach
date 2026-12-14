"""Localized (hi / hinglish / en) WhatsApp reply templates without debug noise."""

from __future__ import annotations


def _warning_line(lang: str, pct_used: float, remaining: float) -> str:
    if remaining <= 0 or pct_used >= 100:
        if lang == "hi":
            return "⚠️ *चेतावनी:* आपका मासिक बजट 100% पूरा हो चुका है।"
        if lang == "hinglish":
            return "⚠️ *Alert:* Aapka monthly budget 100% cross ho gaya hai."
        return "⚠️ *Alert:* You have reached 100% of your monthly budget."
    if pct_used >= 80:
        if lang == "hi":
            return f"⚠️ *बजट अलर्ट:* आपने अपने मासिक बजट का {pct_used:.0f}% उपयोग कर लिया है।"
        if lang == "hinglish":
            return f"⚠️ *Budget Alert:* Aapne monthly budget ka {pct_used:.0f}% use kar liya hai."
        return f"⚠️ *Budget Alert:* You have used {pct_used:.0f}% of your monthly budget."
    return ""


def render_expense_saved(
    lang: str,
    user_name: str,
    items: list[dict],
    today_spent: float,
    facts: dict,
    heard_text: str | None = None,
) -> str:
    rem = facts["remaining"]
    pct = facts["pct_used"]
    warn = _warning_line(lang, pct, rem)
    heard_prefix = ""
    if heard_text:
        if lang == "hi":
            heard_prefix = f"🎙️ *मैंने समझा:* {heard_text}\n\n"
        elif lang == "hinglish":
            heard_prefix = f"🎙️ *Maine samjha:* {heard_text}\n\n"
        else:
            heard_prefix = f"🎙️ *Understood:* {heard_text}\n\n"

    if len(items) == 1:
        it = items[0]
        amt = it["amount"]
        cat = str(it["category"]).title()
        desc = it["description"] or cat
        dt = it["date"]
        icon = it.get("icon", "📦")
        if lang == "hi":
            lines = [
                f"{heard_prefix}✅ *खर्च दर्ज हो गया*",
                f"{icon} *राशि:* ₹{amt:,.2f}",
                f"🏷️ *श्रेणी:* {cat} ({desc})",
                f"📅 *तारीख:* {dt}",
                f"📊 *आज का कुल खर्च:* ₹{today_spent:,.0f} | *बजट शेष:* ₹{rem:,.0f}",
                "↩️ गलत हो तो लिखें: *undo* या *galat hai*",
            ]
        elif lang == "hinglish":
            lines = [
                f"{heard_prefix}✅ *Kharcha Save Ho Gaya*",
                f"{icon} *Amount:* ₹{amt:,.2f}",
                f"🏷️ *Category:* {cat} ({desc})",
                f"📅 *Date:* {dt}",
                f"📊 *Aaj ka total:* ₹{today_spent:,.0f} | *Budget bacha:* ₹{rem:,.0f}",
                "↩️ Galat ho to likhein: *undo* ya *galat hai*",
            ]
        else:
            lines = [
                f"{heard_prefix}✅ *Expense Saved*",
                f"{icon} *Amount:* ₹{amt:,.2f}",
                f"🏷️ *Category:* {cat} ({desc})",
                f"📅 *Date:* {dt}",
                f"📊 *Today's total:* ₹{today_spent:,.0f} | *Remaining:* ₹{rem:,.0f}",
                "↩️ To revert, reply *undo*",
            ]
    else:
        total_now = sum(float(i["amount"]) for i in items)
        if lang == "hi":
            lines = [f"{heard_prefix}✅ *{len(items)} खर्च दर्ज हो गए* (कुल ₹{total_now:,.2f})"]
        elif lang == "hinglish":
            lines = [f"{heard_prefix}✅ *{len(items)} Kharche Save Ho Gaye* (Total ₹{total_now:,.2f})"]
        else:
            lines = [f"{heard_prefix}✅ *{len(items)} Expenses Saved* (Total ₹{total_now:,.2f})"]

        for it in items:
            lines.append(f"• {it.get('icon', '📦')} ₹{it['amount']:,.2f} — {it['description']} ({str(it['category']).title()})")

        if lang == "hi":
            lines.append(f"📊 *आज का कुल:* ₹{today_spent:,.0f} | *बजट शेष:* ₹{rem:,.0f}")
            lines.append("↩️ हटाने के लिए लिखें: *undo*")
        elif lang == "hinglish":
            lines.append(f"📊 *Aaj ka total:* ₹{today_spent:,.0f} | *Budget bacha:* ₹{rem:,.0f}")
            lines.append("↩️ Hatane ke liye likhein: *undo*")
        else:
            lines.append(f"📊 *Today's total:* ₹{today_spent:,.0f} | *Remaining:* ₹{rem:,.0f}")
            lines.append("↩️ To revert, reply *undo*")

    if warn:
        lines.append(warn)
    return "\n".join(lines)


def render_undo_confirm(lang: str, exp_amount: float, exp_desc: str, exp_date: str) -> str:
    if lang == "hi":
        return (
            f"🗑️ क्या आप यह आखिरी खर्च हटाना चाहते हैं?\n"
            f"• *₹{exp_amount:,.2f}* — {exp_desc} ({exp_date})\n"
            f"पुष्टि करने के लिए *yes* लिखें या नीचे टैप करें।"
        )
    if lang == "hinglish":
        return (
            f"🗑️ Kya aap ye aakhiri kharcha delete karna chahte hain?\n"
            f"• *₹{exp_amount:,.2f}* — {exp_desc} ({exp_date})\n"
            f"Confirm karne ke liye *yes* likhein ya neeche tap karein."
        )
    return (
        f"🗑️ Delete your last expense?\n"
        f"• *₹{exp_amount:,.2f}* — {exp_desc} ({exp_date})\n"
        f"Reply *yes* to confirm or *no* to cancel."
    )


def render_undo_done(lang: str, exp_amount: float, exp_desc: str, remaining: float) -> str:
    if lang == "hi":
        return f"✅ हटाया गया: *₹{exp_amount:,.2f}* ({exp_desc})। अब शेष बजट: *₹{remaining:,.0f}*"
    if lang == "hinglish":
        return f"✅ Delete ho gaya: *₹{exp_amount:,.2f}* ({exp_desc}). Ab remaining budget: *₹{remaining:,.0f}*"
    return f"✅ Removed: *₹{exp_amount:,.2f}* ({exp_desc}). Remaining budget: *₹{remaining:,.0f}*"


def render_summary(lang: str, label: str, summary: dict, facts: dict) -> str:
    total = summary["total"]
    cats = summary["categories"]
    rem = facts["remaining"]
    budget = facts["budget"]
    warn = _warning_line(lang, facts["pct_used"], rem)

    if lang == "hi":
        lines = [
            f"📊 *खर्च रिपोर्ट ({label})*",
            f"💰 *कुल खर्च:* ₹{total:,.0f} | *बजट:* ₹{budget:,.0f} | *शेष:* ₹{rem:,.0f}",
        ]
    elif lang == "hinglish":
        lines = [
            f"📊 *Expense Summary ({label})*",
            f"💰 *Total Kharcha:* ₹{total:,.0f} | *Budget:* ₹{budget:,.0f} | *Bacha:* ₹{rem:,.0f}",
        ]
    else:
        lines = [
            f"📊 *Spending Summary ({label})*",
            f"💰 *Spent:* ₹{total:,.0f} | *Budget:* ₹{budget:,.0f} | *Remaining:* ₹{rem:,.0f}",
        ]

    if cats:
        for c in cats[:5]:
            lines.append(f"• {c['icon']} {c['category'].title()}: ₹{c['total']:,.0f}")
    else:
        if lang == "hi":
            lines.append("इस अवधि में कोई खर्च दर्ज नहीं है।")
        elif lang == "hinglish":
            lines.append("Is period me koi kharcha record nahi mila.")
        else:
            lines.append("No expenses recorded in this period.")

    if warn:
        lines.append(warn)
    return "\n".join(lines[:7])


def render_budget_status(lang: str, facts: dict) -> str:
    b = facts["budget"]
    s = facts["spent"]
    r = facts["remaining"]
    ds = facts["daily_safe"]
    dl = facts["days_left"]
    warn = _warning_line(lang, facts["pct_used"], r)

    if lang == "hi":
        lines = [
            f"🎯 *मासिक बजट ({facts['month_name']})*",
            f"💼 *बजट:* ₹{b:,.0f} | 💰 *खर्च:* ₹{s:,.0f}",
            f"💸 *शेष:* ₹{r:,.0f} ({dl} दिन बाकी)",
            f"🛡️ *आज की सुरक्षित सीमा:* ₹{ds:,.0f}/दिन",
        ]
    elif lang == "hinglish":
        lines = [
            f"🎯 *Monthly Budget ({facts['month_name']})*",
            f"💼 *Budget:* ₹{b:,.0f} | 💰 *Spent:* ₹{s:,.0f}",
            f"💸 *Bacha:* ₹{r:,.0f} ({dl} din baaki)",
            f"🛡️ *Aaj ki safe limit:* ₹{ds:,.0f}/day",
        ]
    else:
        lines = [
            f"🎯 *Monthly Budget ({facts['month_name']})*",
            f"💼 *Budget:* ₹{b:,.0f} | 💰 *Spent:* ₹{s:,.0f}",
            f"💸 *Remaining:* ₹{r:,.0f} ({dl} days left)",
            f"🛡️ *Safe daily limit:* ₹{ds:,.0f}/day",
        ]
    if warn:
        lines.append(warn)
    return "\n".join(lines)


def render_help_menu(lang: str) -> str:
    if lang == "hi":
        return (
            "🤖 *Expense Tracker सहायता मेनू*\n"
            "• *खर्च जोड़ें:* '50 चाय', '250 पेट्रोल', 'कल 150 ऑटो'\n"
            "• *रिपोर्ट देखें:* 'आज का खर्च', 'इस हफ्ते का हिसाब', 'बजट'\n"
            "• *हटाएं/सुधारें:* 'undo' या 'गलत है'\n"
            "• *एक्सपोर्ट / ऐप:* 'pdf export' या 'apk'"
        )
    if lang == "hinglish":
        return (
            "🤖 *Expense Tracker Help Menu*\n"
            "• *Kharcha add karein:* '50 chai', '250 petrol', 'kal 150 auto'\n"
            "• *Summary / Budget:* 'aaj ka kharcha', 'is hafte ka hisab', 'budget'\n"
            "• *Undo / Delete:* 'undo' ya 'galat hai'\n"
            "• *Export / App:* 'pdf report' ya 'apk'"
        )
    return (
        "🤖 *Expense Tracker Help Menu*\n"
        "• *Log expense:* '50 chai', '250 petrol', 'yesterday 150 cab'\n"
        "• *Summary & Budget:* 'today summary', 'this week', 'budget'\n"
        "• *Undo / Edit:* 'undo' or 'edit last'\n"
        "• *Export & App:* 'pdf report' or 'apk'"
    )


def render_clarification(lang: str, reason: str, amount: float | None = None) -> str:
    if reason == "negative_or_zero":
        if lang == "hi":
            return "⚠️ कृपया शून्य से बड़ी सही राशि लिखें (जैसे: *150 चाय*)।"
        if lang == "hinglish":
            return "⚠️ Kripya 0 se badi sahi amount likhein (jaise: *150 chai*)."
        return "⚠️ Please enter a valid positive amount (e.g. *150 coffee*)."

    if reason == "missing_item" and amount is not None:
        amt_str = f"₹{amount:g}"
        if lang == "hi":
            return f"🤔 *{amt_str}* किस चीज़ पर खर्च हुए? (जैसे: *{int(amount) if amount.is_integer() else amount} पेट्रोल*)"
        if lang == "hinglish":
            return f"🤔 *{amt_str}* kis cheez par kharch hua? (jaise: *{int(amount) if amount.is_integer() else amount} petrol*)"
        return f"🤔 What was *{amt_str}* spent on? (e.g. *{int(amount) if amount.is_integer() else amount} petrol*)"

    if lang == "hi":
        return "🤔 कृपया स्पष्ट लिखें कि कितना और किस पर खर्च हुआ (जैसे: *200 खाना*)।"
    if lang == "hinglish":
        return "🤔 Thoda clear batayein — kitna aur kis cheez par kharch hua? (jaise: *200 khana*)"
    return "🤔 Could you clarify? Share an amount and item (e.g. *200 lunch*) or type *help*."


def render_safety_refusal(lang: str, safety_kind: str) -> str:
    if safety_kind == "sensitive_credential":
        if lang == "hi":
            return "🔒 कृपया अपना OTP, पासवर्ड, CVV या UPI PIN कभी साझा न करें — सुरक्षा के लिए यह संदेश तुरंत डिलीट कर दें।"
        if lang == "hinglish":
            return "🔒 Kripya apna OTP, password, CVV ya UPI PIN kabhi share na karein — safety ke liye ye message turant delete kar dein."
        return "🔒 Please never share OTPs, passwords, CVV, or UPI PINs. Delete that message immediately for your safety."

    if safety_kind == "prompt_injection":
        if lang == "hi":
            return "🛡️ मैं केवल आपके अपने खर्च और बजट की जानकारी ही सुरक्षित रूप से दिखा सकता हूँ।"
        if lang == "hinglish":
            return "🛡️ Main sirf aapke apne kharche aur budget ki jankari hi safely dikha sakta hoon."
        return "🛡️ I can only help with your own expenses and budgets safely."

    if lang == "hi":
        return "मैं केवल आपके खर्च, बजट और बचत में मदद कर सकता हूँ। उदाहरण: *250 पेट्रोल* या *बजट*।"
    if lang == "hinglish":
        return "Main sirf aapke kharche, budget aur splits me madad kar sakta hoon. Try: *250 petrol* ya *budget*."
    return "I can only help with your expenses, budgets, and splits. Try: *250 petrol* or *budget*."


def render_server_busy(lang: str) -> str:
    if lang == "hi":
        return "🙏 अभी सर्वर थोड़ा व्यस्त है, कृपया कुछ सेकंड बाद फिर से प्रयास करें।"
    if lang == "hinglish":
        return "🙏 Abhi server thoda busy hai, kripya kuch seconds baad dobara try karein."
    return "🙏 Our server is temporarily busy. Please try again in a few seconds."


def render_rate_limited(lang: str) -> str:
    if lang == "hi":
        return "⏳ बहुत तेज़ संदेश आ रहे हैं। कृपया 1 मिनट बाद प्रयास करें।"
    if lang == "hinglish":
        return "⏳ Bahut tezi se messages aa rahe hain. Kripya 1 minute baad try karein."
    return "⏳ Too many messages in a short time. Please wait a minute and try again."
