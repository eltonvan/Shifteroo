from decimal import Decimal

from django.db import migrations, models

# Legal limits that were copied into every profile. They now come from config/compliance.py.
COPIED = [Decimal(v) for v in ('520.00', '538.00', '556.00', '603.00', '633.00')]


def forget_copies(apps, schema_editor):
    apps.get_model('companies', 'CompanyEmployeeProfile').objects.filter(
        minijob_monthly_cap__in=COPIED).update(minijob_monthly_cap=0)


class Migration(migrations.Migration):

    dependencies = [
        ('companies', '0012_keyed_pin_lookup_tax_id'),
    ]

    operations = [
        migrations.AlterField(
            model_name='companyemployeeprofile',
            name='minijob_monthly_cap',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.RunPython(forget_copies, migrations.RunPython.noop),
    ]
