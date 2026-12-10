from django.db import migrations


def backfill_phone_verified(apps, schema_editor):
    UserProfile = apps.get_model('tracker', 'UserProfile')
    UserProfile.objects.exclude(phone_number__startswith='g_').exclude(phone_number='').update(
        phone_verified=True
    )


class Migration(migrations.Migration):

    dependencies = [
        ('tracker', '0031_alter_expense_options_alter_expense_managers_and_more'),
    ]

    operations = [
        migrations.RunPython(backfill_phone_verified, migrations.RunPython.noop),
    ]
