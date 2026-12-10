# Database Backup & Restore Procedure

## 1. Automated Backups
- **Daily GitHub Actions workflow:** [.github/workflows/daily-backup.yml](.github/workflows/daily-backup.yml) runs at **02:30 IST (21:00 UTC)** daily (and can be triggered manually via **Actions -> Daily Database Backup -> Run workflow**).
- It produces both:
  1. A compressed Django JSON fixture (`backup_YYYYMMDD_HHMMSS.json.gz`) via `python manage.py backup_db`.
  2. A PostgreSQL binary dump (`pg_YYYYMMDD_HHMMSS.dump`) via `pg_dump --format=custom`.
- Artifacts are retained for 30 days. Neon Postgres also maintains point-in-time branch snapshots.

---

## 2. How to Restore (Tested Procedure)

### Option A — Restore from PostgreSQL `.dump` (Full DB Restore)
1. Download the `.dump` artifact from GitHub Actions (or create a fresh Neon branch first — **never restore directly onto live production without a test branch**).
2. Verify the target database URL (`TARGET_DATABASE_URL`, e.g., staging/recovery Neon branch):
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl -d "$TARGET_DATABASE_URL" pg_YYYYMMDD_HHMMSS.dump
   ```
3. Run Django migrations & smoke check against the restored DB:
   ```bash
   cd backend
   DATABASE_URL="$TARGET_DATABASE_URL" python manage.py migrate --check
   DATABASE_URL="$TARGET_DATABASE_URL" python manage.py check
   ```

### Option B — Restore from `backup_*.json.gz` (Django `loaddata`)
1. Decompress the fixture:
   ```bash
   gunzip -k backup_YYYYMMDD_HHMMSS.json.gz
   ```
2. Apply schema migrations on a fresh/empty DB and load the fixture:
   ```bash
   cd backend
   DATABASE_URL="$TARGET_DATABASE_URL" python manage.py migrate --noinput
   DATABASE_URL="$TARGET_DATABASE_URL" python manage.py loaddata ../backup_YYYYMMDD_HHMMSS.json
   ```
3. Verify row counts:
   ```bash
   DATABASE_URL="$TARGET_DATABASE_URL" python manage.py shell -c "from django.contrib.auth.models import User; from tracker.models import Expense; print('users:', User.objects.count(), 'expenses:', Expense.all_objects.count())"
   ```
