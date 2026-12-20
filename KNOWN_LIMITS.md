# Known Limitations & Deferred Items (`smart-expense-coach`)

| Item | Current Status | Priority | Notes |
|---|---|---|---|
| **SDK 57 (`1.3.1` / `1.3.2`) users must install SDK 58 APK** | Manual upgrade needed | High | `1.3.x` builds cannot receive SDK 58 (`58.1.0`) OTAs due to native ABI differences. Use backend `min_supported_version_code` when ready to require upgrade. |
| **Auto-Capture (`PaymentNotificationListener`) & Location Tagging removed** | Removed intentionally | Intentional | Removed from `main` (native + JS) to eliminate Google Play Protect blocks and Play Store sensitive-permission rejections. |
| **Pagination & Search Debounce (C3)** | Partial | Medium | Core lists work, but full cursor/infinite scroll + search debounce across all mobile screens is deferred. |
| **Inline Form Errors (C4)** | Partial | Medium | Server validation errors (e.g. weak password) are surfaced via alerts; per-field inline validation on all forms is deferred. |
| **Timezone & Currency Cleanup (C7)** | Partial | Low | Backend defaults to `Asia/Kolkata` and INR (`₹`); full multi-timezone/multi-currency formatting unification is deferred. |
| **Accessibility & Dark Mode Reconcile (F1)** | Partial | Medium | `app.json` sets `userInterfaceStyle: "light"` while `ThemeContext` toggles in-app dark mode; full WCAG/44dp audit across all secondary screens is deferred. |
| **Staging Environment (E4)** | Not set up | Medium | Single Render production service + Neon DB; separate staging service and EAS `staging` channel are deferred. |
| **Hindi i18n (F2)** | Not set up | Low | UI strings are currently English-only (`i18n` translation layer deferred). |
| **Render Free Tier Limits** | 512MB RAM / 1 worker × 4 threads | Medium | Handles ~100 daily active users cleanly, but simultaneous heavy bursts (AI/PDF) queue; upgrade to Render Starter (`WEB_CONCURRENCY=2`) when concurrent traffic grows. |
| **Live WhatsApp Device Smoke Test** | Manual | Low | NLU routing (160 cases) and PaisaMitra tone/formatting (60 cases) are automated in CI; live Baileys WhatsApp session & voice-note end-to-end checks remain manual. |
| **Gitleaks Historical Fingerprints (`.gitleaksignore`)** | Rotated & ignored | Low | 29 historical findings from June–Oct 2026 commits (`paisamitra-...` fallbacks / old dev keys) were removed from `HEAD` and rotated; `.gitleaksignore` suppresses only those exact old commit fingerprints so scheduled full-history scans pass while new leaks still fail. |
