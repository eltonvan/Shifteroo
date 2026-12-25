import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('companies', '0012_keyed_pin_lookup_tax_id'),
        ('subscriptions', '0001_initial'),
    ]

    operations = [
        migrations.DeleteModel(
            name='Subscription',
        ),
        migrations.CreateModel(
            name='Subscription',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('company', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='subscription', to='companies.company')),
                ('livemode', models.BooleanField(default=False)),
                ('stripe_customer_id', models.CharField(blank=True, db_index=True, default='', max_length=255)),
                ('stripe_subscription_id', models.CharField(blank=True, default='', max_length=255)),
                ('status', models.CharField(blank=True, choices=[('', 'Never ordered'), ('incomplete', 'First payment open'), ('incomplete_expired', 'First payment failed'), ('trialing', 'Ordered, trial still running'), ('active', 'Active'), ('past_due', 'Payment overdue'), ('unpaid', 'Unpaid'), ('canceled', 'Cancelled'), ('paused', 'Paused')], default='', max_length=20)),
                ('seats', models.PositiveIntegerField(default=0)),
                ('current_period_end', models.DateTimeField(blank=True, null=True)),
                ('cancel_at', models.DateTimeField(blank=True, null=True)),
                ('intro_ends_at', models.DateTimeField(blank=True, null=True)),
                ('intro_reminder_sent_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
        ),
    ]
