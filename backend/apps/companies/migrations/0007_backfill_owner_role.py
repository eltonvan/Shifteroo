from django.db import migrations


def backfill_owners(apps, schema_editor):
    """Every existing account defaulted to EMPLOYEE, so give each company an owner.

    Picks the earliest-created profile. Check the result on real data.
    """
    Profile = apps.get_model('companies', 'CompanyEmployeeProfile')
    Company = apps.get_model('companies', 'Company')
    for company in Company.objects.all():
        profiles = Profile.objects.filter(company=company)
        if profiles.filter(role='OWNER').exists():
            continue
        first = profiles.order_by('created_at', 'id').first()
        if first:
            Profile.objects.filter(pk=first.pk).update(role='OWNER')


class Migration(migrations.Migration):

    dependencies = [
        ('companies', '0006_companyemployeeprofile_must_change_password'),
    ]

    operations = [
        migrations.RunPython(backfill_owners, migrations.RunPython.noop),
    ]
