# Environment Variables Reference (`smart-expense-coach`)

> **Security rule:** Never commit real values into git. Store secrets only in Render Environment, EAS Secrets, or GitHub Repository Secrets.

## 1. Backend / Render Web Service

| Variable | Purpose | Required in Prod | Where Set |
|---|---|---|---|
| `DJANGO_SECRET_KEY` | Django cryptographic signing key | Yes | Render |
| `DEBUG` | Must be `False` (or unset). Render startup aborts if `DEBUG=True` when `RENDER` is set | No (`False`) | Render |
| `DATABASE_URL` | Neon PostgreSQL connection string (`sslmode=require`) | Yes | Render |
| `ALLOWED_HOSTS` | Comma-separated allowed hostnames | Optional (defaults include `.onrender.com`) | Render |
| `INTERNAL_BOT_SECRET` | Shared secret between WhatsApp bot & Django internal APIs | Yes | Render |
| `DAILY_TIP_SECRET` | Auth header secret for daily tip / push cron triggers | Yes | Render, GitHub Secrets |
| `ADMIN_PUSH_SECRET` | Auth secret for admin push notification endpoints | Yes | Render |
| `GROQ_API_KEY` | Groq LLM API key for AI chat, receipt/voice/WhatsApp parsing | Yes | Render |
| `GROQ_MODEL` | Override Groq model name | No | Render |
| `BREVO_API_KEY` | Brevo HTTP API key for transactional OTP & alert emails | Yes | Render |
| `DEFAULT_FROM_EMAIL` | Sender email address for Brevo/SMTP | Optional | Render |
| `FIREBASE_CREDENTIALS_JSON` | Base64/JSON Firebase Admin service account for FCM push | Yes | Render |
| `SENTRY_DSN` | Backend Sentry DSN for error tracking | Recommended | Render |
| `SENTRY_TRACES_SAMPLE_RATE` | Sentry performance sample rate (default `0.1`) | No | Render |
| `REDIS_URL` | Redis URL for distributed rate-limit cache (falls back to DB cache) | Optional | Render |
| `NUM_PROXIES` | Trusted reverse proxy hops for `X-Forwarded-For` IP extraction (default `1`) | No | Render |
| `WEB_CONCURRENCY` | Gunicorn worker count (keep `1` on 512MB Render free tier) | No | Render |
| `GUNICORN_THREADS` | Gunicorn thread count per worker (default `4`) | No | Render |
| `ALLOW_TEST_OTP` | Must **NOT** be set in production (`true` only allows `123456`/`999999` on `localhost` when `DEBUG=True`) | Never in prod | Local `.env` only |
| `GOOGLE_OAUTH_CLIENT_ID` | Optional extra Google OAuth client ID | No | Render |
| `RENDER` | Automatically set by Render runtime | Auto | Render |

## 2. WhatsApp Bot (`whatsapp_bot/`)

| Variable | Purpose | Where Set |
|---|---|---|
| `DATABASE_URL` | Neon Postgres URL for Baileys auth session persistence (`postgresAuthState.js`) | Render |
| `DJANGO_API_URL` | Internal Django URL (`http://127.0.0.1:8000` in supervisord) | Render (`supervisord.conf`) |
| `INTERNAL_BOT_SECRET` | Matches Django `INTERNAL_BOT_SECRET` | Render |
| `BOT_PORT` | Internal HTTP server port (`3001`) | Render (`supervisord.conf`) |

## 3. Mobile App (`mobile_app/` / EAS)

| Variable | Purpose | Where Set |
|---|---|---|
| `EXPO_PUBLIC_SENTRY_DSN` | Mobile Sentry DSN for JS/native crash reporting | EAS Environment (`production`) |
| `EXPO_PUBLIC_API_URL` | Optional override for backend base URL | EAS / Local |

## 4. GitHub Actions (`ci.yml`, `daily-backup.yml`, `uptime-ping.yml`)

| Secret Name | Purpose | Where Set |
|---|---|---|
| `NEON_DATABASE_URL` | Read-only/backup connection string for `daily-backup.yml` `pg_dump` | GitHub Repo Secrets |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token for `/ready/` downtime alerts | GitHub Repo Secrets |
| `TELEGRAM_CHAT_ID` | Telegram chat ID for `/ready/` downtime alerts | GitHub Repo Secrets |

> Note: `DATABASE_URL` (for `daily-backup.yml`) and `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` (for `uptime-ping.yml`) are optional — workflows skip gracefully when unset.
