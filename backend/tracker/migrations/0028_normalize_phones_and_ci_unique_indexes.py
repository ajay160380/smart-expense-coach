import logging
from django.db import migrations
from tracker.services.identity import normalize_phone

logger = logging.getLogger(__name__)


def normalize_existing_phones(apps, schema_editor):
    UserProfile = apps.get_model("tracker", "UserProfile")
    seen_phones = set(
        UserProfile.objects.values_list("phone_number", flat=True)
    )
    duplicates = []

    for profile in UserProfile.objects.all().order_by("id"):
        raw = profile.phone_number or ""
        if not raw or str(raw).startswith("g_"):
            continue

        canonical = normalize_phone(raw)
        if not canonical or canonical == raw:
            continue

        if canonical in seen_phones and UserProfile.objects.filter(phone_number=canonical).exclude(pk=profile.pk).exists():
            duplicates.append((profile.pk, profile.user_id, raw, canonical))
            logger.warning(
                "Skipping phone normalization for profile_id=%s user_id=%s (%r -> %r): canonical phone already exists",
                profile.pk,
                profile.user_id,
                raw,
                canonical,
            )
            continue

        seen_phones.discard(raw)
        seen_phones.add(canonical)
        profile.phone_number = canonical
        profile.save(update_fields=["phone_number"])

    if duplicates:
        logger.warning(
            "Phone normalization completed with %d duplicate(s) preserved untouched: %s",
            len(duplicates),
            duplicates,
        )


def create_ci_unique_indexes(apps, schema_editor):
    User = apps.get_model("auth", "User")
    from django.db.models import Count
    from django.db.models.functions import Lower

    dup_usernames = list(
        User.objects.annotate(u_lower=Lower("username"))
        .values("u_lower")
        .annotate(c=Count("id"))
        .filter(c__gt=1)
    )
    if dup_usernames:
        logger.warning("Cannot create unique_auth_user_username_ci; duplicates found: %s", dup_usernames)
    else:
        schema_editor.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS unique_auth_user_username_ci ON auth_user (LOWER(username));"
        )

    dup_emails = list(
        User.objects.exclude(email="")
        .annotate(e_lower=Lower("email"))
        .values("e_lower")
        .annotate(c=Count("id"))
        .filter(c__gt=1)
    )
    if dup_emails:
        logger.warning("Cannot create unique_auth_user_email_ci; duplicates found: %s", dup_emails)
    else:
        schema_editor.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS unique_auth_user_email_ci ON auth_user (LOWER(email)) WHERE email <> '';"
        )


def drop_ci_unique_indexes(apps, schema_editor):
    schema_editor.execute("DROP INDEX IF EXISTS unique_auth_user_username_ci;")
    schema_editor.execute("DROP INDEX IF EXISTS unique_auth_user_email_ci;")


class Migration(migrations.Migration):

    dependencies = [
        ("tracker", "0027_expense_receipt_b64_userprofile_last_token_activity"),
    ]

    operations = [
        migrations.RunPython(normalize_existing_phones, migrations.RunPython.noop),
        migrations.RunPython(create_ci_unique_indexes, drop_ci_unique_indexes),
    ]
