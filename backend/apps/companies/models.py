from django.db import models
from django.contrib.auth.models import User
from django.contrib.auth.hashers import make_password, check_password
from django.utils import timezone
import base64
import hashlib
import hmac
import secrets
from django.conf import settings

from apps.authentication.models import hash_key
from config.compliance import minijob_limit


# The tablet repeats this derivation in the browser to check PINs while offline.
OFFLINE_PIN_ITERATIONS = 100_000


def offline_pin_salt(company_id) -> bytes:
    return hmac.new(settings.SECRET_KEY.encode(), f'offline-pin:{company_id}'.encode(), hashlib.sha256).digest()[:16]


def offline_pin_verifier(company_id, raw_pin: str) -> str:
    derived = hashlib.pbkdf2_hmac('sha256', raw_pin.encode(), offline_pin_salt(company_id), OFFLINE_PIN_ITERATIONS)
    return base64.b64encode(derived).decode()


def pin_lookup_hash(company_id, raw_pin: str) -> str:
    """Finds the person with a PIN. Keyed with the server secret: a stolen database
    alone cannot be searched for the 1,000,000 possible PINs."""
    return hmac.new(settings.SECRET_KEY.encode(), f'pin-lookup:{company_id}:{raw_pin}'.encode(), hashlib.sha256).hexdigest()


class Company(models.Model):
    name = models.CharField(max_length=255)
    address = models.TextField()
    # Not unique: anybody could otherwise claim a company's tax ID before its owner does.
    tax_id = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class Location(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    name = models.CharField(max_length=255)
    address = models.TextField()
    geofence_radius = models.FloatField(help_text="Radius in meters")
    coordinates = models.CharField(max_length=255, help_text="Latitude,Longitude")
    # Written to the NFC tag at the door. Useless without the shop's network.
    tap_token = models.CharField(max_length=32, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class CompanyEmployeeProfile(models.Model):
    CONTRACT_TYPES = [
        ('FULL_TIME', 'Full Time'),
        ('PART_TIME', 'Part Time'),
        ('MINIJOB', 'Minijob'),
    ]

    ROLES = [
        ('OWNER', 'Owner / Admin'),
        ('SUPERVISOR', 'Supervisor'),
        ('EMPLOYEE', 'Employee'),
    ]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='company_employeeprofile')
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    location = models.ForeignKey(Location, on_delete=models.RESTRICT)
    role = models.CharField(max_length=20, choices=ROLES, default='EMPLOYEE')
    contract_type = models.CharField(max_length=20, choices=CONTRACT_TYPES)
    max_hours_per_week = models.FloatField(default=40.0)
    hourly_wage = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    # A lower limit agreed with this person; 0 = the legal limit of the month in question.
    minijob_monthly_cap = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    pin_hash = models.CharField(max_length=128, blank=True, default='')
    pin_lookup = models.CharField(max_length=64, blank=True, default='', db_index=True)
    pin_set_at = models.DateTimeField(null=True, blank=True)
    pin_offline = models.CharField(max_length=64, blank=True, default='')
    must_change_password = models.BooleanField(default=False)

    def minijob_cap(self, on=None):
        """What this person may earn in the month of `on` (default: this month)."""
        legal = minijob_limit(on)
        return min(self.minijob_monthly_cap, legal) if self.minijob_monthly_cap else legal

    def set_pin(self, raw_pin: str):
        if not raw_pin or not raw_pin.isdigit():
            raise ValueError('PIN muss 4-6 Ziffern enthalten')
        if len(raw_pin) < 4 or len(raw_pin) > 6:
            raise ValueError('PIN muss 4-6 Ziffern enthalten')
        self.pin_hash = make_password(raw_pin)
        self.pin_lookup = pin_lookup_hash(self.company_id, raw_pin)
        self.pin_offline = offline_pin_verifier(self.company_id, raw_pin)
        self.pin_set_at = timezone.now()

    def clear_pin(self):
        self.pin_hash = self.pin_lookup = self.pin_offline = ''
        self.pin_set_at = None

    def check_pin(self, raw_pin: str) -> bool:
        if not self.pin_hash:
            return False
        return check_password(raw_pin, self.pin_hash)

    def __str__(self):
        return f"{self.user.first_name} {self.user.last_name}".strip() or self.user.username


class Shift(models.Model):
    SHIFT_STATUS_CHOICES = [
        ('DRAFT', 'Draft'),
        ('PUBLISHED', 'Published'),
    ]

    location = models.ForeignKey(Location, on_delete=models.RESTRICT)
    employee = models.ForeignKey(CompanyEmployeeProfile, on_delete=models.CASCADE)
    start_time = models.DateTimeField(db_index=True)
    end_time = models.DateTimeField(db_index=True)
    break_minutes = models.IntegerField(default=0)
    status = models.CharField(max_length=20, choices=SHIFT_STATUS_CHOICES, default='DRAFT', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Shift {self.start_time} - {self.end_time}"


class TimeEntry(models.Model):
    TIME_ENTRY_STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('APPROVED', 'Approved'),
        ('FLAGGED', 'Flagged'),
    ]

    employee = models.ForeignKey(CompanyEmployeeProfile, on_delete=models.PROTECT)
    shift = models.ForeignKey(Shift, on_delete=models.RESTRICT, null=True, blank=True)
    clock_in = models.DateTimeField(db_index=True)
    clock_out = models.DateTimeField(null=True, blank=True)
    break_minutes = models.IntegerField(default=0)
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    # Recorded by mistake: kept for the record, ignored everywhere else.
    is_void = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=TIME_ENTRY_STATUS_CHOICES, default='PENDING', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=['employee', 'clock_out']),
        ]

    def __str__(self):
        return f"{self.employee.user.first_name} {self.employee.user.last_name} - {self.clock_in}"


class AuditLog(models.Model):
    ACTION_CHOICES = [
        ('CREATE', 'Create'),
        ('UPDATE', 'Update'),
        ('DELETE', 'Delete'),
    ]

    time_entry = models.ForeignKey(TimeEntry, on_delete=models.SET_NULL, null=True)
    changed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    payload = models.JSONField()
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)

    def __str__(self):
        return f"{self.action} - {self.time_entry_id}"


class TimeEntryCorrection(models.Model):
    """One manual change to recorded working time. Append-only."""
    time_entry = models.ForeignKey(TimeEntry, on_delete=models.PROTECT, related_name='corrections')
    corrected_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    corrected_at = models.DateTimeField(auto_now_add=True, db_index=True)
    reason = models.TextField()
    # {field: {"old": value, "new": value}}
    changes = models.JSONField()

    class Meta:
        ordering = ['-corrected_at', '-id']

    def __str__(self):
        return f'Correction of entry {self.time_entry_id}'


class KioskDevice(models.Model):
    """A paired tablet. Its secret exists in `raw_token` right after pairing; stored is only the hash."""
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    location = models.ForeignKey(Location, on_delete=models.CASCADE)
    name = models.CharField(max_length=255, blank=True, default='')
    token_hash = models.CharField(max_length=64, unique=True)
    is_active = models.BooleanField(default=True)
    paired_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(null=True, blank=True)
    # The shop's address as the server sees it; phones must come from the same network.
    last_ip = models.GenericIPAddressField(null=True, blank=True)

    def save(self, *args, **kwargs):
        if self._state.adding and not self.token_hash:
            self.raw_token = secrets.token_hex(32)
            self.token_hash = hash_key(self.raw_token)
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.name or self.pk} ({self.company.name})'


class DevicePairingCode(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    location = models.ForeignKey(Location, on_delete=models.CASCADE)
    code = models.CharField(max_length=8, unique=True)
    created_by = models.ForeignKey(User, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    @property
    def is_valid(self) -> bool:
        return (
            self.used_at is None
            and self.expires_at > timezone.now()
        )

    def __str__(self):
        return f'{self.code} ({self.company.name})'


class KioskPunch(models.Model):
    """One clock action recorded by the tablet, possibly while offline.

    Kept even when it cannot be applied, so that no recorded time is lost.
    """
    ACTIONS = [('IN', 'Clock in'), ('OUT', 'Clock out')]
    STATUSES = [('OK', 'Applied'), ('CONFLICT', 'Needs a manager')]

    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    location = models.ForeignKey(Location, on_delete=models.CASCADE)
    device = models.ForeignKey(KioskDevice, on_delete=models.CASCADE)
    client_id = models.CharField(max_length=36)
    employee = models.ForeignKey(CompanyEmployeeProfile, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=3, choices=ACTIONS)
    punched_at = models.DateTimeField()
    break_minutes = models.IntegerField(default=0)
    received_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=10, choices=STATUSES)
    message = models.CharField(max_length=255, blank=True, default='')
    time_entry = models.ForeignKey(TimeEntry, on_delete=models.SET_NULL, null=True, blank=True)
    resolved = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['device', 'client_id'], name='unique_punch_per_device')]
