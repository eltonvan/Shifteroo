from rest_framework import serializers
from .models import Task, TimesheetEntry, TimeCard
from apps.companies.serializers import CompanyEmployeeProfileSerializer

class TaskSerializer(serializers.ModelSerializer):
    assigned_to = CompanyEmployeeProfileSerializer(read_only=True)
    assigned_to_id = serializers.PrimaryKeyRelatedField(
        queryset=CompanyEmployeeProfile.objects.all(),
        source='assigned_to',
        write_only=True
    )
    
    class Meta:
        model = Task
        fields = '__all__'
        read_only_fields = ('created_by', 'created_at', 'updated_at')

class TimesheetEntrySerializer(serializers.ModelSerializer):
    employee = CompanyEmployeeProfileSerializer(read_only=True)
    employee_id = serializers.PrimaryKeyRelatedField(
        queryset=CompanyEmployeeProfile.objects.all(),
        source='employee',
        write_only=True
    )
    
    class Meta:
        model = TimesheetEntry
        fields = '__all__'
        read_only_fields = ('created_at', 'updated_at')

class TimeCardSerializer(serializers.ModelSerializer):
    employee = CompanyEmployeeProfileSerializer(read_only=True)
    timesheet_entry_id = serializers.PrimaryKeyRelatedField(
        queryset=TimesheetEntry.objects.all(),
        source='timesheet_entry',
        write_only=True
    )
    
    class Meta:
        model = TimeCard
        fields = '__all__'
        read_only_fields = ('created_at', 'updated_at')