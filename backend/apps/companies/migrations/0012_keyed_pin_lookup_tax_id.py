import hashlib
import hmac

from django.conf import settings
from django.db import migrations, models


def rekey_pin_lookups(apps, schema_editor):
    """The PIN lookup used to be a plain SHA-256. PINs are 4-6 digits, so each old value is
    found by trying every PIN once and then stored under the keyed value."""
    Profile = apps.get_model('companies', 'CompanyEmployeeProfile')
    secret = settings.SECRET_KEY.encode()
    for profile in Profile.objects.exclude(pin_lookup=''):
        for length in (6, 5, 4):
            for number in range(10 ** length):
                pin = str(number).zfill(length)
                if hashlib.sha256(f'{profile.company_id}:{pin}'.encode()).hexdigest() == profile.pin_lookup:
                    new = hmac.new(secret, f'pin-lookup:{profile.company_id}:{pin}'.encode(), hashlib.sha256).hexdigest()
                    Profile.objects.filter(pk=profile.pk).update(pin_lookup=new)
                    break
            else:
                continue
            break


class Migration(migrations.Migration):
    dependencies = [('companies', '0011_offline_clock_and_tap')]

    operations = [
        migrations.AlterField(
            model_name='company',
            name='tax_id',
            field=models.CharField(max_length=100),
        ),
        migrations.RunPython(rekey_pin_lookups, migrations.RunPython.noop),
    ]
