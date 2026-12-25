from decimal import Decimal
from django.db.models import Q
from django.contrib.auth.models import User
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import Throttled
from apps.authentication.serializers import UserSerializer
from config.compliance import LAW, minimum_wage
from .access import EMPLOYEE
from .counters import counters
from .rules import WorkingDay, exceeds_daily_max, hours_text, required_break_minutes, span_hours, worked_hours
from .base import ScopedPrimaryKeyRelatedField, TenantModelSerializer
from .models import (
    Company, Location, CompanyEmployeeProfile, Shift, TimeEntry, TimeEntryCorrection,
    AuditLog, KioskDevice, DevicePairingCode, pin_lookup_hash,
)


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = ['id', 'name', 'address', 'tax_id', 'created_at', 'updated_at']


class LocationSerializer(TenantModelSerializer):
    company_name = serializers.CharField(source='company.name', read_only=True)

    class Meta:
        model = Location
        fields = ['id', 'company', 'company_name', 'name', 'address', 'geofence_radius', 'coordinates', 'created_at', 'updated_at']
        read_only_fields = ('company',)


def validate_minimum_wage(value):
    min_wage = minimum_wage()
    if value < min_wage:
        raise serializers.ValidationError(
            f"Stundenlohn darf nicht unter dem gesetzlichen Mindestlohn von "
            f"{min_wage} EUR liegen (MiLoG)"
        )
    return value


def validate_pin_format(value):
    """New PINs have 6 digits. Older 4-5 digit PINs keep working until they are changed."""
    if value and (not value.isdigit() or len(value) != 6):
        raise serializers.ValidationError('PIN muss genau 6 Ziffern enthalten')
    return value


PIN_COLLISION_LIMIT = 5  # per non-owner and hour


def validate_pin_free(company, pin, instance=None, membership=None):
    """PINs identify people at the kiosk, so they must be unique.

    Saying "taken" reveals that somebody uses that PIN, so non-owners get only
    a few such answers before they are blocked.
    """
    key = None
    if membership and not membership.is_owner:
        key = f'pin_collisions:{membership.user.pk}'
        if counters.get(key, 0) >= PIN_COLLISION_LIMIT:
            raise Throttled(detail='Zu viele PIN-Versuche. Bitte später erneut versuchen.')

    taken = CompanyEmployeeProfile.objects.filter(company=company, pin_lookup=pin_lookup_hash(company.id, pin))
    if instance:
        taken = taken.exclude(pk=instance.pk)
    if taken.exists():
        if key:
            counters.set(key, counters.get(key, 0) + 1, 3600)
        raise serializers.ValidationError({'pin': 'Diese PIN ist bereits vergeben.'})


class CompanyEmployeeProfileSerializer(TenantModelSerializer):
    user = UserSerializer(read_only=True)
    location = ScopedPrimaryKeyRelatedField(queryset=Location.objects.all())
    location_name = serializers.CharField(source='location.name', read_only=True)
    contract_type_display = serializers.CharField(source='get_contract_type_display', read_only=True)
    role_display = serializers.CharField(source='get_role_display', read_only=True)
    is_active = serializers.BooleanField(source='user.is_active', read_only=True)

    pin = serializers.CharField(write_only=True, required=False, allow_blank=True, validators=[validate_pin_format])

    owner_only_fields = ('role', 'contract_type', 'max_hours_per_week', 'hourly_wage', 'minijob_monthly_cap', 'location')
    private_fields = ('hourly_wage', 'minijob_monthly_cap', 'pin_set_at')
    write_once_fields = ('user_id',)

    class Meta:
        model = CompanyEmployeeProfile
        fields = [
            'id', 'user', 'company', 'location', 'location_name',
            'role', 'role_display', 'contract_type', 'contract_type_display', 'max_hours_per_week',
            'hourly_wage', 'minijob_monthly_cap', 'pin', 'pin_set_at', 'is_active',
            'must_change_password', 'created_at', 'updated_at',
        ]
        read_only_fields = ('company', 'pin_set_at', 'must_change_password')

    def validate_hourly_wage(self, value):
        # Saving a PIN repeats the stored wage: that is no new decision.
        if self.instance is not None and value == self.instance.hourly_wage:
            return value
        return validate_minimum_wage(value)

    def update(self, instance, validated_data):
        pin = validated_data.pop('pin', None)
        if pin is not None:
            if pin:
                validate_pin_free(instance.company, pin, instance, self.membership)
                instance.set_pin(pin)
            else:
                instance.clear_pin()
        return super().update(instance, validated_data)


class EmployeeSummarySerializer(serializers.ModelSerializer):
    """Employee as embedded in other resources: no wages, no PIN data."""
    user = UserSerializer(read_only=True)
    location_name = serializers.CharField(source='location.name', read_only=True)

    class Meta:
        model = CompanyEmployeeProfile
        fields = ['id', 'user', 'location', 'location_name']


class EmployeeInviteSerializer(serializers.Serializer):
    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    username = serializers.CharField(
        max_length=150, required=False, allow_blank=True, validators=[UnicodeUsernameValidator()])
    location = ScopedPrimaryKeyRelatedField(queryset=Location.objects.all(), required=False)
    role = serializers.ChoiceField(choices=CompanyEmployeeProfile.ROLES, default=EMPLOYEE)
    contract_type = serializers.ChoiceField(choices=CompanyEmployeeProfile.CONTRACT_TYPES)
    max_hours_per_week = serializers.FloatField(required=False, min_value=0, max_value=60)
    hourly_wage = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, validators=[validate_minimum_wage])
    pin = serializers.CharField(required=False, allow_blank=True, validators=[validate_pin_format])

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('Zu dieser E-Mail gibt es schon ein Konto.')
        return value

    def validate_username(self, value):
        if '@' in value:
            raise serializers.ValidationError('Der Benutzername darf kein @ enthalten.')
        if value and User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError('Dieser Benutzername ist vergeben.')
        return value


class OneTimePasswordSerializer(serializers.Serializer):
    one_time_password = serializers.CharField()


class EmployeeInviteResponseSerializer(serializers.Serializer):
    employee = CompanyEmployeeProfileSerializer()
    one_time_password = serializers.CharField()


class OnboardingLocationSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    address = serializers.CharField()
    geofence_radius = serializers.FloatField(default=100.0, min_value=0)
    coordinates = serializers.CharField(max_length=255, default='0,0')


class CompanyOnboardingSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    address = serializers.CharField()
    tax_id = serializers.CharField(max_length=100)
    location = OnboardingLocationSerializer()


class ShiftSerializer(TenantModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    location_name = serializers.CharField(source='location.name', read_only=True)

    class Meta:
        model = Shift
        fields = [
            'id', 'location', 'location_name', 'employee', 'employee_name',
            'start_time', 'end_time', 'break_minutes', 'status', 'created_at', 'updated_at',
        ]
        extra_kwargs = {'break_minutes': {'min_value': 0}}

    def validate(self, data):
        if not {'start_time', 'end_time', 'break_minutes', 'employee'} & set(data):
            return data  # e.g. publishing

        start_time = self.merged(data, 'start_time')
        end_time = self.merged(data, 'end_time')
        break_minutes = self.merged(data, 'break_minutes') or 0

        if start_time > timezone.now() and not self.merged(data, 'employee').user.is_active:
            raise serializers.ValidationError('Diese Person ist deaktiviert und kann nicht eingeplant werden')

        if end_time <= start_time:
            raise serializers.ValidationError("Endzeit muss nach der Startzeit liegen")

        needed = required_break_minutes(worked_hours(start_time, end_time, break_minutes))
        if break_minutes < needed:
            raise serializers.ValidationError(
                f"Bei dieser Arbeitszeit sind mindestens {needed} Minuten Pause erforderlich (ArbZG § 4)"
            )

        others = Shift.objects.filter(employee=self.merged(data, 'employee'))
        if self.instance:
            others = others.exclude(pk=self.instance.pk)
        if others.filter(start_time__lt=end_time, end_time__gt=start_time).exists():
            raise serializers.ValidationError("Die Schicht überschneidet sich mit einer anderen Schicht")

        # The limit is per day, not per shift.
        same_day = others.filter(start_time__date=timezone.localdate(start_time))
        day = WorkingDay(sorted([
            (start_time, end_time, break_minutes), *same_day.values_list('start_time', 'end_time', 'break_minutes'),
        ]))
        if exceeds_daily_max(day.worked):
            raise serializers.ValidationError(
                f"Die tägliche Arbeitszeit darf {LAW['ARBZG_MAX_DAILY_HOURS']} Stunden nicht überschreiten (ArbZG § 3). "
                f"Mit dieser Schicht wären es {hours_text(day.worked)}."
            )
        if day.break_problem:
            raise serializers.ValidationError(f'{day.break_problem} (ArbZG § 4)')

        return data


class PublishSerializer(serializers.Serializer):
    start = serializers.DateTimeField()
    end = serializers.DateTimeField()


# Changing any of these on a recorded entry is a correction.
CORRECTABLE_FIELDS = ('clock_in', 'clock_out', 'break_minutes', 'shift', 'is_void')


class TimeEntrySerializer(TenantModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    reason = serializers.CharField(write_only=True, required=False)

    write_once_fields = ('employee',)

    class Meta:
        model = TimeEntry
        fields = [
            'id', 'employee', 'employee_name', 'shift', 'clock_in', 'clock_out',
            'break_minutes', 'approved_by', 'status', 'is_void', 'reason', 'created_at', 'updated_at',
        ]
        read_only_fields = ('approved_by',)
        extra_kwargs = {'break_minutes': {'min_value': 0}}

    def validate(self, data):
        clock_in = self.merged(data, 'clock_in')
        clock_out = self.merged(data, 'clock_out')

        break_minutes = self.merged(data, 'break_minutes') or 0

        # Only what cannot be true is refused. Too long, too little break or rest: that is reported
        # (rules.warnings_for), because what was worked must be recorded as it was.
        times_changed = bool({'clock_in', 'clock_out', 'break_minutes'} & set(data))
        if times_changed and clock_out and clock_in:
            if clock_out <= clock_in:
                raise serializers.ValidationError('„Gehen“ muss nach „Kommen“ liegen')
            if span_hours(clock_in, clock_out) > 24:
                raise serializers.ValidationError('Eine Buchung kann höchstens 24 Stunden dauern')
            if break_minutes and Decimal(break_minutes) / 60 >= span_hours(clock_in, clock_out):
                raise serializers.ValidationError('Die Pause ist länger als die Arbeitszeit')

        approves = data.get('status') == 'APPROVED'
        if approves and not clock_out:
            raise serializers.ValidationError('Eine laufende Buchung kann erst nach dem Ausstempeln freigegeben werden')

        employee = self.merged(data, 'employee')
        if (times_changed or approves or 'is_void' in data) and employee and clock_in and not self.merged(data, 'is_void'):
            others = TimeEntry.objects.filter(employee=employee, is_void=False)
            if self.instance:
                others = others.exclude(pk=self.instance.pk)
            if clock_out:
                others = others.filter(clock_in__lt=clock_out)
            # An entry without clock-out is still running and covers everything after its start.
            if others.filter(Q(clock_out__isnull=True) | Q(clock_out__gt=clock_in)).exists():
                raise serializers.ValidationError(
                    'Die Zeit überschneidet sich mit einer anderen Buchung dieses Mitarbeiters '
                    '(oder es läuft bereits eine Buchung ohne Ausstempeln).')

        is_correction = self.instance is None or any(
            name in data and data[name] != getattr(self.instance, name) for name in CORRECTABLE_FIELDS
        )
        if is_correction and not data.get('reason'):
            raise serializers.ValidationError({'reason': 'A reason is required when recorded time is changed.'})

        return data


class TimeEntryCorrectionSerializer(TenantModelSerializer):
    employee_name = serializers.CharField(source='time_entry.employee.user.get_full_name', read_only=True)
    corrected_by_name = serializers.CharField(source='corrected_by.get_full_name', read_only=True)

    class Meta:
        model = TimeEntryCorrection
        fields = ['id', 'time_entry', 'employee_name', 'corrected_by', 'corrected_by_name', 'corrected_at', 'reason', 'changes']
        read_only_fields = fields


class AuditLogSerializer(TenantModelSerializer):
    time_entry_id = serializers.IntegerField(source='time_entry.id', read_only=True)
    changed_by_name = serializers.CharField(source='changed_by.get_full_name', read_only=True)

    class Meta:
        model = AuditLog
        fields = ['id', 'time_entry', 'time_entry_id', 'changed_by', 'changed_by_name', 'action', 'payload', 'timestamp']
        read_only_fields = fields


class KioskPairInputSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=8)


class KioskPairResponseSerializer(serializers.Serializer):
    device_token = serializers.CharField()
    company_name = serializers.CharField()
    location_name = serializers.CharField()
    company_id = serializers.IntegerField()
    location_id = serializers.IntegerField()


class KioskIdentifyInputSerializer(serializers.Serializer):
    pin = serializers.CharField(max_length=6, min_length=4)


class KioskIdentifyResponseSerializer(serializers.Serializer):
    employee_id = serializers.IntegerField()
    display_name = serializers.CharField()
    state = serializers.CharField()
    open_entry_id = serializers.IntegerField(required=False, allow_null=True)
    clocked_in_at = serializers.DateTimeField(required=False, allow_null=True)


class DevicePairingCodeSerializer(TenantModelSerializer):
    location_name = serializers.CharField(source='location.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.get_full_name', read_only=True)

    class Meta:
        model = DevicePairingCode
        fields = ['id', 'company', 'location', 'location_name', 'code', 'created_by', 'created_by_name', 'created_at', 'expires_at', 'used_at', 'is_valid']
        read_only_fields = ['company', 'code', 'created_by', 'expires_at', 'used_at', 'is_valid']


class KioskErrorSerializer(serializers.Serializer):
    error = serializers.CharField()


class KioskDeviceSerializer(TenantModelSerializer):
    location_name = serializers.CharField(source='location.name', read_only=True)

    class Meta:
        model = KioskDevice
        fields = ['id', 'company', 'location', 'location_name', 'name', 'is_active', 'paired_at', 'last_seen_at']
        read_only_fields = ['company', 'location', 'paired_at', 'last_seen_at']
