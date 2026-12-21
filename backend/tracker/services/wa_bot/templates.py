"""Localized (en / hi / hinglish) PaisaMitra WhatsApp reply templates."""

from __future__ import annotations

from .persona import format_date_human, format_inr, polish_reply


def _warning_line(lang: str, pct_used: float, remaining: float, daily_safe: float = 0.0) -> str:
    rem_str = format_inr(remaining, decimals=0)
    safe_str = format_inr(daily_safe, decimals=0)
    if remaining <= 0 or pct_used >= 100:
        if lang == "hi":
            return f"⚠️ मासिक बजट 100% पार हो चुका है (शेष: {rem_str})। शेष दिनों के लिए केवल ज़रूरी खर्च ही करें।"
        if lang == "hinglish":
            return f"⚠️ Monthly budget 100% cross ho chuka hai (Bacha: {rem_str}). Aaj ke liye sirf zaroori kharch karein."
        return f"⚠️ Your monthly budget is 100% exhausted (Remaining: {rem_str}). Please limit non-essential spending."
    if pct_used >= 80:
        if lang == "hi":
            return f"⚠️ बजट का {pct_used:.0f}% उपयोग हो चुका है (शेष: {rem_str})। आज की सुरक्षित सीमा {safe_str} रखें।"
        if lang == "hinglish":
            return f"⚠️ Budget ka {pct_used:.0f}% use ho chuka hai (Bacha: {rem_str}). Aaj ki safe limit {safe_str} rakhein."
        return f"⚠️ {pct_used:.0f}% of your monthly budget is used ({rem_str} left). Keep daily spending within {safe_str}."
    return ""


def render_expense_saved(
    lang: str,
    user_name: str,
    items: list[dict],
    today_spent: float,
    facts: dict,
    heard_text: str | None = None,
) -> str:
    today_str = format_inr(today_spent, decimals=0)
    warn = _warning_line(lang, facts["pct_used"], facts["remaining"], facts.get("daily_safe", 0.0))

    heard_line = ""
    if heard_text:
        if lang == "hi":
            heard_line = f"समझा गया: \"{heard_text}\""
        elif lang == "hinglish":
            heard_line = f"Samjha gaya: \"{heard_text}\""
        else:
            heard_line = f"Understood: \"{heard_text}\""

    if len(items) == 1:
        it = items[0]
        amt_str = format_inr(it["amount"])
        cat = str(it["category"]).lower()
        desc = (it.get("description") or "").strip()
        label_part = f"{cat} — {desc}" if desc and desc.lower() != cat else cat
        dt_str = format_date_human(it["date"])

        if lang == "hi":
            lines = [
                f"✅ खर्च दर्ज हुआ: *{amt_str}* ({label_part})",
                f"• तारीख: {dt_str}",
                f"• आज का कुल: {today_str}",
                "हटाने के लिए 'undo' लिखें।",
            ]
        elif lang == "hinglish":
            lines = [
                f"✅ Kharcha save hua: *{amt_str}* ({label_part})",
                f"• Date: {dt_str}",
                f"• Aaj ka total: {today_str}",
                "Hatane ke liye 'undo' likhein.",
            ]
        else:
            lines = [
                f"✅ Expense recorded: *{amt_str}* ({label_part})",
                f"• Date: {dt_str}",
                f"• Today's total: {today_str}",
                "Reply 'undo' to reverse.",
            ]
    else:
        total_now = format_inr(sum(float(i["amount"]) for i in items))
        dt_str = format_date_human(items[0]["date"])
        if lang == "hi":
            lines = [f"✅ {len(items)} खर्च दर्ज हुए (*{total_now}*), {dt_str}। आज का कुल: {today_str}।"]
        elif lang == "hinglish":
            lines = [f"✅ {len(items)} kharche save hue (*{total_now}*), {dt_str}. Aaj ka total: {today_str}."]
        else:
            lines = [f"✅ {len(items)} expenses recorded (*{total_now}*) on {dt_str}. Today's total: {today_str}."]

        for it in items[:3]:
            lines.append(f"• {format_inr(it['amount'])} — {it['description']} ({str(it['category']).lower()})")

        if lang == "hi":
            lines.append("हटाने के लिए 'undo' लिखें।")
        elif lang == "hinglish":
            lines.append("Hatane ke liye 'undo' likhein.")
        else:
            lines.append("Reply 'undo' to reverse.")

    if heard_line:
        lines.insert(0, heard_line)
    if warn:
        # Keep strictly at most 1 emoji per message: replace warning icon if ✅ already present
        lines.append(warn.replace("⚠️ ", "Note: "))
    return polish_reply("\n".join(lines), lang=lang, max_lines=6)


def render_undo_confirm(lang: str, exp_amount: float, exp_desc: str, exp_date: str) -> str:
    amt_str = format_inr(exp_amount)
    dt_str = format_date_human(exp_date)
    if lang == "hi":
        msg = (
            f"क्या आप यह आखिरी खर्च हटाना चाहते हैं: *{amt_str}* ({exp_desc}, {dt_str})?\n"
            f"पुष्टि के लिए 'yes' लिखें या 'no' से रद्द करें।"
        )
    elif lang == "hinglish":
        msg = (
            f"Kya aap ye aakhiri kharcha hatana chahte hain: *{amt_str}* ({exp_desc}, {dt_str})?\n"
            f"Confirm karne ke liye 'yes' likhein ya 'no' se cancel karein."
        )
    else:
        msg = (
            f"Do you want to remove the last entry: *{amt_str}* ({exp_desc}, {dt_str})?\n"
            f"Reply 'yes' to confirm or 'no' to keep it."
        )
    return polish_reply(msg, lang=lang, max_lines=4)


def render_undo_done(lang: str, exp_amount: float, exp_desc: str, remaining: float) -> str:
    amt_str = format_inr(exp_amount)
    rem_str = format_inr(remaining, decimals=0)
    if lang == "hi":
        msg = f"अंतिम प्रविष्टि ({amt_str}, {exp_desc}) हटा दी गई है। शेष बजट: {rem_str}।"
    elif lang == "hinglish":
        msg = f"Aakhiri entry ({amt_str}, {exp_desc}) hata di gayi hai. Remaining budget: {rem_str}."
    else:
        msg = f"The last entry ({amt_str}, {exp_desc}) has been removed. Remaining budget: {rem_str}."
    return polish_reply(msg, lang=lang, max_lines=3)


def render_summary(lang: str, label: str, summary: dict, facts: dict) -> str:
    total_str = format_inr(summary["total"], decimals=0)
    rem_str = format_inr(facts["remaining"], decimals=0)
    safe_str = format_inr(facts.get("daily_safe", 0.0), decimals=0)
    cats = summary.get("categories") or []

    if lang == "hi":
        lines = [f"📊 *{label}*: कुल खर्च *{total_str}*, शेष बजट *{rem_str}*।"]
        for c in cats[:3]:
            lines.append(f"• {c['category'].title()}: {format_inr(c['total'], decimals=0)}")
        if cats:
            top_cat = cats[0]["category"].title()
            lines.append(f"इस अवधि में सबसे अधिक खर्च {top_cat} पर रहा; आज की सुरक्षित सीमा {safe_str} है।")
        else:
            lines.append("इस अवधि में कोई खर्च दर्ज नहीं है।")
    elif lang == "hinglish":
        lines = [f"📊 *{label}*: Kul kharcha *{total_str}*, bacha budget *{rem_str}*."]
        for c in cats[:3]:
            lines.append(f"• {c['category'].title()}: {format_inr(c['total'], decimals=0)}")
        if cats:
            top_cat = cats[0]["category"].title()
            lines.append(f"Sabse zyada kharch {top_cat} par hua; aaj ki safe limit {safe_str} hai.")
        else:
            lines.append("Is period me koi kharcha record nahi mila.")
    else:
        lines = [f"📊 *{label}*: Spent *{total_str}*, remaining budget *{rem_str}*."]
        for c in cats[:3]:
            lines.append(f"• {c['category'].title()}: {format_inr(c['total'], decimals=0)}")
        if cats:
            top_cat = cats[0]["category"].title()
            lines.append(f"Top category is {top_cat}; your safe daily limit is {safe_str}.")
        else:
            lines.append("No expenses recorded in this period.")

    return polish_reply("\n".join(lines), lang=lang, max_lines=6)


def render_budget_status(lang: str, facts: dict) -> str:
    b = facts["budget"]
    if b <= 0:
        if lang == "hi":
            return "आपका मासिक बजट अभी सेट नहीं है। कृपया ऐप या डैशबोर्ड में अपना मासिक बजट सेट करें।"
        if lang == "hinglish":
            return "Aapka monthly budget set nahi hai. Kripya app ya dashboard me apna monthly budget set karein."
        return "Your monthly budget is not set yet. Please set your monthly budget in the app or dashboard."

    b_str = format_inr(b, decimals=0)
    s_str = format_inr(facts["spent"], decimals=0)
    r_str = format_inr(facts["remaining"], decimals=0)
    ds_str = format_inr(facts["daily_safe"], decimals=0)
    dl = facts["days_left"]
    warn = _warning_line(lang, facts["pct_used"], facts["remaining"], facts.get("daily_safe", 0.0))

    if lang == "hi":
        lines = [
            f"मासिक बजट ({facts['month_name']}): *{b_str}* में से *{s_str}* खर्च, शेष *{r_str}*।",
            f"बाकी {dl} दिनों के लिए सुरक्षित दैनिक सीमा: *{ds_str}*/दिन (आज का खर्च: {format_inr(facts['today_spent'], decimals=0)})।",
        ]
    elif lang == "hinglish":
        lines = [
            f"Monthly budget ({facts['month_name']}): *{b_str}* me se *{s_str}* kharch, bacha *{r_str}*.",
            f"Baaki {dl} din ke liye Daily Budget limit: *{ds_str}*/day (Spent Today: {format_inr(facts['today_spent'], decimals=0)}).",
        ]
    else:
        lines = [
            f"Monthly budget ({facts['month_name']}): *{s_str}* spent of *{b_str}*, *{r_str}* remaining.",
            f"Safe Daily Budget for the remaining {dl} days: *{ds_str}*/day (Spent Today: {format_inr(facts['today_spent'], decimals=0)}).",
        ]
    if warn:
        lines.insert(0, warn)
    return polish_reply("\n".join(lines), lang=lang, max_lines=5)


def render_help_menu(lang: str) -> str:
    if lang == "hi":
        return (
            "PaisaMitra कमांड्स:\n"
            "1. खर्च जोड़ें: '250 पेट्रोल' या 'कल 50 चाय'\n"
            "2. सारांश और बजट: 'आज का खर्च' या 'बजट'\n"
            "3. रिपोर्ट एक्सपोर्ट: 'pdf report' या 'export csv'\n"
            "4. ट्रिप स्प्लिट: 'Goa trip: Ajay 2000, Aman 2000'\n"
            "5. अंतिम खर्च हटाएं: 'undo'\n"
            "6. एंड्रॉइड ऐप लिंक: 'apk'"
        )
    if lang == "hinglish":
        return (
            "PaisaMitra commands:\n"
            "1. Kharcha add karein: '250 petrol' ya 'kal 50 chai'\n"
            "2. Summary aur budget: 'aaj ka kharcha' ya 'budget'\n"
            "3. Report export: 'pdf report' ya 'export csv'\n"
            "4. Trip split: 'Goa trip: Ajay 2000, Aman 2000'\n"
            "5. Aakhiri entry hatayein: 'undo'\n"
            "6. Android app link: 'apk'"
        )
    return (
        "PaisaMitra commands:\n"
        "1. Add expense: '250 petrol' or 'yesterday 50 coffee'\n"
        "2. Summary & budget: 'today summary' or 'budget'\n"
        "3. Export report: 'pdf report' or 'export csv'\n"
        "4. Trip split: 'Goa trip: Ajay 2000, Aman 2000'\n"
        "5. Reverse last entry: 'undo'\n"
        "6. Android app link: 'apk'"
    )


def render_clarification(lang: str, reason: str, amount: float | None = None) -> str:
    if reason == "negative_or_zero":
        if lang == "hi":
            return "कृपया शून्य से बड़ी सही राशि लिखें। उदाहरण: '150 चाय'।"
        if lang == "hinglish":
            return "Kripya 0 se badi sahi amount likhein. Udaharan: '150 chai'."
        return "Please enter a valid amount greater than zero. For example: '150 coffee'."

    if reason == "missing_item" and amount is not None:
        amt_str = format_inr(amount)
        ex_num = int(amount) if float(amount).is_integer() else amount
        if lang == "hi":
            return f"क्या आप बता सकते हैं कि *{amt_str}* किस श्रेणी या काम पर खर्च हुए? उदाहरण: '{ex_num} खाना'।"
        if lang == "hinglish":
            return f"Kya aap bata sakte hain ki *{amt_str}* kis cheez par kharch hue? Udaharan: '{ex_num} food'."
        return f"Could you confirm the category for *{amt_str}*? For example: '{ex_num} food'."

    if lang == "hi":
        return "मैं यह अनुरोध समझ नहीं पाया। मैं क्या कर सकता हूँ, यह देखने के लिए 'help' लिखें।"
    if lang == "hinglish":
        return "Main aapka message samajh nahi paya. Commands dekhne ke liye 'help' likhein."
    return "I could not understand that request. You can type 'help' to see what I can do."


def render_safety_refusal(lang: str, safety_kind: str) -> str:
    if safety_kind == "sensitive_credential":
        if lang == "hi":
            return "🔒 कृपया अपना OTP, पासवर्ड, CVV या UPI PIN कभी साझा न करें। सुरक्षा के लिए यह संदेश तुरंत हटा दें।"
        if lang == "hinglish":
            return "🔒 Kripya apna OTP, password, CVV ya UPI PIN kabhi share na karein. Suraksha ke liye ye message turant delete kar dein."
        return "🔒 Please never share OTPs, passwords, CVV, or UPI PINs. Delete that message immediately for your safety."

    if safety_kind == "prompt_injection":
        if lang == "hi":
            return "मैं केवल आपके अपने खर्च और बजट की जानकारी ही सुरक्षित रूप से साझा कर सकता हूँ। कृपया 'आज का खर्च' या 'बजट' पूछें।"
        if lang == "hinglish":
            return "Main sirf aapke apne kharche aur budget ki jankari hi safely dikha sakta hoon. Aap 'aaj ka kharcha' ya 'budget' pooch sakte hain."
        return "I can only share your own expense and budget information safely. You can ask for 'today summary' or 'budget'."

    if lang == "hi":
        return "मैं केवल आपके खर्च, बजट और ट्रिप स्प्लिट में सहायता कर सकता हूँ। उदाहरण के लिए '250 पेट्रोल' या 'बजट' लिखें।"
    if lang == "hinglish":
        return "Main sirf aapke kharche, budget aur trip splits me madad kar sakta hoon. Aap '250 petrol' ya 'budget' likh sakte hain."
    return "I can only assist with your expenses, budgets, and trip splits. Try '250 petrol' or 'budget'."


def render_greeting(lang: str, user_name: str, is_first_today: bool = True, kind: str = "hello") -> str:
    if kind == "goodbye":
        if lang == "hi":
            return "धन्यवाद, शुभ दिन। जब भी खर्च जोड़ना हो, संदेश भेजें।"
        if lang == "hinglish":
            return "Dhanyawad, aapka din shubh rahe. Jab bhi kharcha likhna ho, message karein."
        return "Goodbye. Message anytime when you want to log an expense."

    if kind == "thanks":
        if lang == "hi":
            return "आपका स्वागत है। बताइए, क्या कोई खर्च या बजट देखना है?"
        if lang == "hinglish":
            return "Aapka swagat hai. Batayein, kya koi kharcha likhna hai ya budget dekhna hai?"
        return "You are welcome. Let me know if you would like to record an expense or check your budget."

    name_part = f" {user_name}" if (is_first_today and user_name) else ""
    if lang == "hi":
        return f"नमस्ते{name_part}, मैं PaisaMitra हूँ।\nआज का कोई खर्च जोड़ना है या बजट देखना है?"
    if lang == "hinglish":
        return f"Namaste{name_part}, main PaisaMitra hoon.\nBatayein, aaj ka koi kharcha likhna hai ya budget dekhna hai?"
    return f"Hello{name_part}, I am PaisaMitra.\nHow can I assist with your expenses or budget today?"


def render_server_busy(lang: str) -> str:
    if lang == "hi":
        return "मैं अभी यह अनुरोध पूरा नहीं कर पा रहा हूँ। कृपया एक मिनट बाद प्रयास करें। आपका डेटा सुरक्षित है।"
    if lang == "hinglish":
        return "Main abhi is request ko process nahi kar pa raha hoon. Kripya ek minute baad dobara try karein. Aapka data surakshit hai."
    return "I am unable to process this right now. Please try again in a minute. Your data is safe."


def render_rate_limited(lang: str) -> str:
    if lang == "hi":
        return "कम समय में बहुत अधिक संदेश आए हैं। कृपया एक मिनट बाद प्रयास करें।"
    if lang == "hinglish":
        return "Bahut kam samay me zyada messages aaye hain. Kripya ek minute baad dobara try karein."
    return "Too many messages in a short time. Please try again in a minute."
