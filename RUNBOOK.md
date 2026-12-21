# Operations & Incident Runbook (`smart-expense-coach`)

## 1. Login Breaks
1. Check `https://expense-coach-prxm.onrender.com/ready/` (should return `200 {"status": "ok"}`).
2. Check Render logs for `tracker.auth`, `RATE_LIMITED`, or DB errors.
3. Verify `DEBUG` is `False` and `DATABASE_URL` is valid in Render Environment.
4. Test identifier normalization: all phones are canonicalized to `91XXXXXXXXXX` (`tracker/services/identity.py`); emails/usernames are lowercased.
5. If a specific user is locked out due to 5 failed attempts, wait 15 minutes or clear rate-limit cache via Django shell.

## 2. OTP Fails (WhatsApp or Email)
1. **WhatsApp OTP**: Check Render logs for `[program:whatsappbot]` (`WhatsApp Bot is ready and connected`). If Baileys disconnected (`401` / logged out), re-scan QR or clear `baileys_auth` session in Postgres and restart service.
2. **Email OTP**: Check Render logs for Brevo HTTP API errors (`BREVO_API_KEY` valid, sender verified, daily quota not exceeded).
3. Verify `INTERNAL_BOT_SECRET` matches between Django and `whatsapp_bot`.

## 3. Mobile App Shows Black Screen or Crash on Launch
1. Check Sentry for `runtimeVersion` and `updateId` tags.
2. Roll back the bad OTA immediately:
   ```bash
   cd mobile_app
   npx eas-cli update:list --branch production
   npx eas-cli update:republish --group <LAST_GOOD_GROUP_ID>
   ```
3. Never call `Updates.reloadAsync()` in background (`updates.js` enforces `AppState.currentState === 'active'`).
4. Note: `errorTracking.js` includes a 2-crash boot guard so `expo-updates` falls back to the embedded bundle after 2 consecutive startup crashes.

## 4. Database Backup & Restore (Neon Postgres)
Automated daily `pg_dump` runs via `.github/workflows/daily-backup.yml`. See [RESTORE.md](RESTORE.md) for the full restore drill. Quick steps:
1. Download the latest `pg_YYYYMMDD_HHMMSS.dump` (or `backup_YYYYMMDD_HHMMSS.json.gz`) artifact from GitHub Actions (`Daily Database Backup`).
2. Create a temporary Neon branch (or new database) to verify the dump before touching production:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl -d "$TARGET_NEON_DATABASE_URL" pg_YYYYMMDD_HHMMSS.dump
   ```
3. Verify row counts (`auth_user`, `tracker_expense`, `tracker_userprofile`), then switch `DATABASE_URL` in Render if restoring production.

## 5. Secret Rotation Order (Zero-Downtime)
Always rotate in this exact order: **Create new -> Update Render -> Redeploy -> Verify -> Revoke old**.
1. **`INTERNAL_BOT_SECRET` / `DAILY_TIP_SECRET` / `ADMIN_PUSH_SECRET`**:
   - Generate new random 32+ char secret -> update in Render Environment (shared by Django + WhatsApp bot + push daemon in the same container) -> update `DAILY_TIP_SECRET` in GitHub Repo Secrets if used by cron -> Trigger Manual Deploy -> verify `/ready/` and WhatsApp bot -> discard old value.
2. **`GROQ_API_KEY` / `BREVO_API_KEY` / `SENTRY_DSN`**:
   - Create new key in provider dashboard -> update in Render (or EAS for `EXPO_PUBLIC_SENTRY_DSN`) -> Redeploy -> test AI/OTP -> revoke old key in provider dashboard.
3. **`DJANGO_SECRET_KEY`**:
   - Update in Render -> Redeploy (note: invalidates web sessions/CSRF cookies; DRF API tokens remain valid).
4. **`DATABASE_URL`**:
   - Rotate password/role in Neon -> update `DATABASE_URL` in Render + `NEON_DATABASE_URL` in GitHub Secrets -> Redeploy -> verify `/ready/`.

## 6. Keep-Alive Monitoring (`/ready/`)
- **Primary**: Google Apps Script time-driven trigger (`pingRender`, every 5 minutes) pinging `https://expense-coach-prxm.onrender.com/ready/` so the Render free tier stays warm.
- **Secondary**: `.github/workflows/uptime-ping.yml` (`*/10 * * * *`), with optional Telegram downtime alerts when `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are set.
