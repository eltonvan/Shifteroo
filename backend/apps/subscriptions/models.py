from django.db import models


class Subscription(models.Model):
    """What we know about a company's paid subscription: a copy of Stripe's record.

    Stripe is the source of truth. `billing.sync` overwrites this; nothing else sets it.
    """
    STATUS_CHOICES = [
        ('', 'Never ordered'),
        ('incomplete', 'First payment open'),
        ('incomplete_expired', 'First payment failed'),
        ('trialing', 'Ordered, trial still running'),
        ('active', 'Active'),
        ('past_due', 'Payment overdue'),
        ('unpaid', 'Unpaid'),
        ('canceled', 'Cancelled'),
        ('paused', 'Paused'),
    ]
    # Full access. While a payment is overdue Stripe still retries and reminds.
    LIVE_STATUSES = ('trialing', 'active', 'past_due')

    company = models.OneToOneField('companies.Company', on_delete=models.CASCADE, related_name='subscription')
    # Test-mode and live-mode ids are different worlds: a test order never counts once live keys are set.
    livemode = models.BooleanField(default=False)
    stripe_customer_id = models.CharField(max_length=255, blank=True, default='', db_index=True)
    stripe_subscription_id = models.CharField(max_length=255, blank=True, default='')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, blank=True, default='')
    seats = models.PositiveIntegerField(default=0)
    current_period_end = models.DateTimeField(null=True, blank=True)
    cancel_at = models.DateTimeField(null=True, blank=True)
    intro_ends_at = models.DateTimeField(null=True, blank=True)
    intro_reminder_sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'{self.company} - {self.status or "never ordered"}'
