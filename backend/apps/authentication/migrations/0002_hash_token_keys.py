import hashlib

from django.db import migrations, models


def hash_existing(apps, schema_editor):
    AuthToken = apps.get_model('authentication', 'AuthToken')
    for key in list(AuthToken.objects.values_list('key', flat=True)):
        if len(key) != 64:  # not hashed yet
            AuthToken.objects.filter(pk=key).update(key=hashlib.sha256(key.encode()).hexdigest())


class Migration(migrations.Migration):
    dependencies = [('authentication', '0001_device_tokens')]

    operations = [
        migrations.AlterField(
            model_name='authtoken',
            name='key',
            field=models.CharField(editable=False, max_length=64, primary_key=True, serialize=False),
        ),
        migrations.RunPython(hash_existing, migrations.RunPython.noop),
    ]
