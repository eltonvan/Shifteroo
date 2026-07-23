from rest_framework import serializers
from django.contrib.auth.models import User
from .models import EmployeeProfile, Shift, TimeEntry, AuditLog

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'first_name', 'last_name')

class EmployeeProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    
    class Meta:
        model = EmployeeProfile
        fields = ('id', 'user', 'contract_type', 'hourly_wage', 'minijob_monthly_cap', 'created_at', 'updated_at')
        
class ShiftSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    
    class Meta:
        model = Shift
        fields = ('id', 'employee', 'employee_name', 'start_time', 'end_time', 'role', 'color_code', 'status', 'created_at', 'updated_at')
        
    def get_employee_name(self, obj):
        if obj.employee and obj.employee.user:
            return obj.employee.user.get_full_name()
        return "Unknown Employee"

class ShiftCreateUpdateSerializer(serializers.ModelSerializer):
    # This serializer is used for creating or updating shifts
    class Meta:
        model = Shift
        fields = ('id', 'employee', 'start_time', 'end_time', 'role', 'color_code', 'status')
        
class TimeEntrySerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    
    class Meta:
        model = TimeEntry
        fields = ('id', 'employee', 'employee_name', 'clock_in', 'clock_out', 'created_at', 'updated_at')
        
    def get_employee_name(self, obj):
        if obj.employee and obj.employee.user:
            return obj.employee.user.get_full_name()
        return "Unknown Employee"

class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = ('id', 'user', 'action_type', 'shift', 'description', 'created_at')