import hashlib

from django.db import migrations


def hash_tokens(apps, schema_editor):
    """The tablets keep their secret and stay paired; the database keeps only its hash."""
    for device in apps.get_model('companies', 'KioskDevice').objects.all():
        device.token_hash = hashlib.sha256(device.token_hash.encode()).hexdigest()
        device.save(update_fields=['token_hash'])


class Migration(migrations.Migration):

    dependencies = [
        ('companies', '0013_minijob_cap_follows_the_law'),
    ]

    operations = [
        migrations.RenameField('kioskdevice', 'device_token', 'token_hash'),
        # No way back: the secrets themselves are gone. Older code would need every tablet paired again.
        migrations.RunPython(hash_tokens),
    ]
