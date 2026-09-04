from datetime import timedelta
from decimal import Decimal
from django.contrib.auth.models import User
from rest_framework import serializers
from apps.authentication.serializers import UserSerializer
from config.compliance import STATUTORY_DEFAULTS
from .models import Company, Location, CompanyEmployeeProfile, Shift, TimeEntry, AuditLog, KioskDevice, DevicePairingCode


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = ['id', 'name', 'address', 'tax_id', 'created_at', 'updated_at']


class LocationSerializer(serializers.ModelSerializer):
    company_name = serializers.CharField(source='company.name', read_only=True)

    class Meta:
        model = Location
        fields = ['id', 'company', 'company_name', 'name', 'address', 'geofence_radius', 'coordinates', 'created_at', 'updated_at']


class CompanyEmployeeProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    user_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), source='user', write_only=True
    )
    location_name = serializers.CharField(source='location.name', read_only=True)
    contract_type_display = serializers.CharField(source='get_contract_type_display', read_only=True)
    role_display = serializers.CharField(source='get_role_display', read_only=True)

    pin = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = CompanyEmployeeProfile
        fields = [
            'id', 'user', 'user_id', 'company', 'location', 'location_name',
            'role', 'role_display', 'contract_type', 'contract_type_display', 'max_hours_per_week',
            'hourly_wage', 'minijob_monthly_cap', 'pin', 'pin_set_at',
            'created_at', 'updated_at',
        ]
        read_only_fields = ('pin_set_at',)

    def validate_pin(self, value):
        if value:
            if not value.isdigit():
                raise serializers.ValidationError('PIN muss 4-6 Ziffern enthalten')
            if len(value) < 4 or len(value) > 6:
                raise serializers.ValidationError('PIN muss 4-6 Ziffern enthalten')
        return value

    def update(self, instance, validated_data):
        pin = validated_data.pop('pin', None)
        if pin is not None:
            if pin:
                instance.set_pin(pin)
            else:
                instance.pin_hash = ''
                instance.pin_lookup = ''
                instance.pin_set_at = None
                instance.save(update_fields=['pin_hash', 'pin_lookup', 'pin_set_at'])
        return super().update(instance, validated_data)

    def validate_hourly_wage(self, value):
        min_wage = STATUTORY_DEFAULTS['MINIMUM_WAGE_HOURLY_EUR']
        if value < min_wage:
            raise serializers.ValidationError(
                f"Stundenlohn darf nicht unter dem gesetzlichen Mindestlohn von "
                f"{min_wage} EUR liegen (MiLoG)"
            )
        return value


class ShiftSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    location_name = serializers.CharField(source='location.name', read_only=True)

    class Meta:
        model = Shift
        fields = [
            'id', 'location', 'location_name', 'employee', 'employee_name',
            'start_time', 'end_time', 'break_minutes', 'status', 'created_at', 'updated_at',
        ]

    def validate_employee(self, value):
        request = self.context.get('request')
        if request and hasattr(request.user, 'company_employeeprofile'):
            user_company = request.user.company_employeeprofile.company
            if value.company != user_company:
                raise serializers.ValidationError("Mitarbeiter gehort nicht zu Ihrem Unternehmen")
        return value

    def validate(self, data):
        start_time = data['start_time']
        end_time = data['end_time']
        break_minutes = data.get('break_minutes', 0)

        if end_time <= start_time:
            raise serializers.ValidationError("Endzeit muss nach der Startzeit liegen")

        shift_duration = (end_time - start_time).total_seconds() / 3600

        max_daily = float(STATUTORY_DEFAULTS['ARBZG_MAX_DAILY_HOURS'])
        tier2_thresh = float(STATUTORY_DEFAULTS['BREAK_TIER_2_THRESHOLD_HOURS'])
        tier2_min = STATUTORY_DEFAULTS['BREAK_TIER_2_REQUIRED_MINUTES']
        tier1_thresh = float(STATUTORY_DEFAULTS['BREAK_TIER_1_THRESHOLD_HOURS'])
        tier1_min = STATUTORY_DEFAULTS['BREAK_TIER_1_REQUIRED_MINUTES']

        if shift_duration > max_daily:
            raise serializers.ValidationError(
                f"Die tagliche Arbeitszeit darf {max_daily} Stunden nicht uberschreiten (ArbZG SS3)"
            )

        if shift_duration > tier2_thresh and break_minutes < tier2_min:
            raise serializers.ValidationError(
                f"Bei mehr als {tier2_thresh} Stunden Arbeitszeit sind mindestens "
                f"{tier2_min} Minuten Pause erforderlich (ArbZG SS4)"
            )
        elif shift_duration >= tier1_thresh and break_minutes < tier1_min:
            raise serializers.ValidationError(
                f"Bei {tier1_thresh}-{tier2_thresh} Stunden Arbeitszeit sind mindestens "
                f"{tier1_min} Minuten Pause erforderlich (ArbZG SS4)"
            )

        return data


class TimeEntrySerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)

    class Meta:
        model = TimeEntry
        fields = [
            'id', 'employee', 'employee_name', 'shift', 'clock_in', 'clock_out',
            'break_minutes', 'approved_by', 'status', 'created_at', 'updated_at',
        ]
        read_only_fields = ('approved_by',)

    def validate_employee(self, value):
        request = self.context.get('request')
        if request and hasattr(request.user, 'company_employeeprofile'):
            user_company = request.user.company_employeeprofile.company
            if value.company != user_company:
                raise serializers.ValidationError("Mitarbeiter gehort nicht zu Ihrem Unternehmen")
        return value

    def validate(self, data):
        clock_in = data.get('clock_in')
        clock_out = data.get('clock_out')

        max_daily = float(STATUTORY_DEFAULTS['ARBZG_MAX_DAILY_HOURS'])
        min_rest = float(STATUTORY_DEFAULTS['ARBZG_MIN_REST_HOURS'])

        if clock_out and clock_in:
            if clock_out <= clock_in:
                raise serializers.ValidationError("Clock-out muss nach Clock-in liegen")

            duration = (clock_out - clock_in).total_seconds() / 3600
            if duration > max_daily:
                raise serializers.ValidationError(
                    f"Die tagliche Arbeitszeit darf {max_daily} Stunden nicht uberschreiten (ArbZG SS3)"
                )

        if clock_in and self.instance is None:
            employee = data.get('employee')
            last_entry = TimeEntry.objects.filter(
                employee=employee,
                clock_out__isnull=False,
            ).order_by('-clock_out').first()

            if last_entry:
                gap = clock_in - last_entry.clock_out
                if gap < timedelta(hours=min_rest):
                    raise serializers.ValidationError(
                        f"Zwischen zwei Schichten mussen mindestens {min_rest} Stunden Ruhezeit liegen (ArbZG SS5)"
                    )

        return data


class AuditLogSerializer(serializers.ModelSerializer):
    time_entry_id = serializers.IntegerField(source='time_entry.id', read_only=True)
    changed_by_name = serializers.CharField(source='changed_by.get_full_name', read_only=True)

    class Meta:
        model = AuditLog
        fields = ['id', 'time_entry', 'time_entry_id', 'changed_by', 'changed_by_name', 'action', 'payload', 'timestamp']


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


class KioskClockInputSerializer(serializers.Serializer):
    employee_id = serializers.IntegerField()
    pin = serializers.CharField(max_length=6, min_length=4)


class KioskClockResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimeEntry
        fields = ['id', 'employee', 'clock_in', 'clock_out', 'status']


class DevicePairingCodeSerializer(serializers.ModelSerializer):
    location_name = serializers.CharField(source='location.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.get_full_name', read_only=True)

    class Meta:
        model = DevicePairingCode
        fields = ['id', 'company', 'location', 'location_name', 'code', 'created_by', 'created_by_name', 'created_at', 'expires_at', 'used_at', 'is_valid']
        read_only_fields = ['company', 'code', 'created_by', 'expires_at', 'is_valid']


class KioskErrorSerializer(serializers.Serializer):
    error = serializers.CharField()


class KioskDeviceSerializer(serializers.ModelSerializer):
    location_name = serializers.CharField(source='location.name', read_only=True)

    class Meta:
        model = KioskDevice
        fields = ['id', 'company', 'location', 'location_name', 'name', 'device_token', 'is_active', 'paired_at', 'last_seen_at']
        read_only_fields = ['device_token', 'paired_at']
