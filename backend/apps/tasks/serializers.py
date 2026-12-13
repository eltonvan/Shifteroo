from rest_framework import serializers
from .models import Task, TaskTemplate, TaskTemplateItem, TaskAssignment, TaskAssignmentItem, TimesheetEntry, TimeCard
from apps.companies.base import ScopedPrimaryKeyRelatedField, TenantModelSerializer
from apps.companies.models import CompanyEmployeeProfile
from apps.companies.serializers import EmployeeSummarySerializer


def _employee_field(source):
    return ScopedPrimaryKeyRelatedField(
        queryset=CompanyEmployeeProfile.objects.all(), source=source, write_only=True)


class TaskSerializer(TenantModelSerializer):
    assigned_to = EmployeeSummarySerializer(read_only=True)
    assigned_to_id = _employee_field('assigned_to')

    class Meta:
        model = Task
        fields = '__all__'
        read_only_fields = ('created_by', 'created_at', 'updated_at')


class TaskTemplateItemSerializer(TenantModelSerializer):
    write_once_fields = ('template',)

    class Meta:
        model = TaskTemplateItem
        fields = '__all__'


class TaskTemplateSerializer(TenantModelSerializer):
    items = TaskTemplateItemSerializer(many=True, read_only=True)

    class Meta:
        model = TaskTemplate
        fields = ['id', 'company', 'name', 'created_by', 'created_at', 'items']
        read_only_fields = ('company', 'created_by', 'created_at')


class TaskAssignmentItemSerializer(TenantModelSerializer):
    class Meta:
        model = TaskAssignmentItem
        fields = ['id', 'assignment', 'description', 'is_completed', 'completed_at']
        read_only_fields = ('assignment',)


class TaskAssignmentSerializer(TenantModelSerializer):
    employee = EmployeeSummarySerializer(read_only=True)
    employee_id = _employee_field('employee')
    template_name = serializers.CharField(source='template.name', read_only=True)
    items = TaskAssignmentItemSerializer(many=True, read_only=True)

    write_once_fields = ('employee_id', 'template')

    class Meta:
        model = TaskAssignment
        fields = ['id', 'employee', 'employee_id', 'template', 'template_name', 'assigned_by', 'assigned_at', 'time_entry', 'is_completed', 'completed_at', 'items']
        read_only_fields = ('assigned_by', 'assigned_at')


class TimesheetEntrySerializer(TenantModelSerializer):
    employee = EmployeeSummarySerializer(read_only=True)
    employee_id = _employee_field('employee')

    class Meta:
        model = TimesheetEntry
        fields = '__all__'
        read_only_fields = ('created_at', 'updated_at')


class TimeCardSerializer(TenantModelSerializer):
    employee = EmployeeSummarySerializer(read_only=True)
    employee_id = _employee_field('employee')
    timesheet_entry = serializers.PrimaryKeyRelatedField(read_only=True)
    timesheet_entry_id = ScopedPrimaryKeyRelatedField(
        queryset=TimesheetEntry.objects.all(), source='timesheet_entry', write_only=True)

    class Meta:
        model = TimeCard
        fields = '__all__'
        read_only_fields = ('created_at', 'updated_at')

    def validate(self, data):
        employee = self.merged(data, 'employee')
        sheet = self.merged(data, 'timesheet_entry')
        if sheet.employee_id != employee.pk:
            raise serializers.ValidationError({'timesheet_entry_id': 'Belongs to another employee.'})
        return data
