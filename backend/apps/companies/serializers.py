from rest_framework import serializers
from .models import Company, Location, CompanyEmployeeProfile, Shift, TimeEntry, AuditLog
from django.contrib.auth.models import User

# Serializers for companies app
class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = '__all__'

class LocationSerializer(serializers.ModelSerializer):
    company_name = serializers.CharField(source='company.name', read_only=True)
    
    class Meta:
        model = Location
        fields = '__all__'

# Serializers for employees app
class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'first_name', 'last_name')

class CompanyEmployeeProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    location_name = serializers.CharField(source='location.name', read_only=True)
    contract_type_display = serializers.CharField(source='get_contract_type_display', read_only=True)
    
    class Meta:
        model = CompanyEmployeeProfile
        fields = '__all__'

# Serializers for timeclock app
class ShiftSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    location_name = serializers.CharField(source='location.name', read_only=True)
    
    class Meta:
        model = Shift
        fields = '__all__'
        
    def validate(self, data):
        # ArbZG compliance validation for break requirements
        start_time = data['start_time']
        end_time = data['end_time']
        
        # Calculate shift duration in hours
        shift_duration = (end_time - start_time).total_seconds() / 3600
        
        # Get break minutes from data or default to zero
        break_minutes = data.get('break_minutes', 0)
        
        # Validate break requirements according to ArbZG §4
        if shift_duration > 9 and break_minutes < 45:
            raise serializers.ValidationError("Shifts longer than 9 hours must have at least 45 minutes break (ArbZG §4)")
        elif shift_duration >= 6 and shift_duration <= 9 and break_minutes < 30:
            raise serializers.ValidationError("Shifts between 6-9 hours must have at least 30 minutes break (ArbZG §4)")
        
        return data

class TimeEntrySerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    
    class Meta:
        model = TimeEntry
        fields = '__all__'
        
    def validate(self, data):
        # ArbZG compliance validation for rest periods and daily limits
        clock_in = data['clock_in']
        clock_out = data['clock_out'] if 'clock_out' in data else None
        
        # Validate minimum rest period (ArbZG §5)
        # This is a simplified version - in reality you'd need to check the previous shift
        # For now, we'll focus on clock out time validation when it's available
        if clock_out and clock_in:
            duration = (clock_out - clock_in).total_seconds() / 3600
            if duration > 10:  # Flag if exceeds 10 hours daily (ArbZG §3)
                raise serializers.ValidationError("Daily working time exceeds 10 hours limit (ArbZG §3)")
        
        return data

class AuditLogSerializer(serializers.ModelSerializer):
    time_entry_id = serializers.IntegerField(source='time_entry.id', read_only=True)
    changed_by_name = serializers.CharField(source='changed_by.get_full_name', read_only=True)
    
    class Meta:
        model = AuditLog
        fields = '__all__'