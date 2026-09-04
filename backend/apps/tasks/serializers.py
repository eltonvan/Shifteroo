from rest_framework import serializers
from .models import Task, TaskTemplate, TaskTemplateItem, TaskAssignment, TaskAssignmentItem, TimesheetEntry, TimeCard
from apps.companies.models import CompanyEmployeeProfile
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

    def validate_assigned_to_id(self, value):
        request = self.context.get('request')
        if request and hasattr(request.user, 'company_employeeprofile'):
            user_company = request.user.company_employeeprofile.company
            if value.company != user_company:
                raise serializers.ValidationError('Mitarbeiter gehört nicht zu Ihrem Unternehmen')
        return value


class TaskTemplateItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskTemplateItem
        fields = '__all__'
        read_only_fields = ('template',)


class TaskTemplateSerializer(serializers.ModelSerializer):
    items = TaskTemplateItemSerializer(many=True, read_only=True)

    class Meta:
        model = TaskTemplate
        fields = ['id', 'company', 'name', 'created_by', 'created_at', 'items']
        read_only_fields = ('company', 'created_by', 'created_at')


class TaskAssignmentItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskAssignmentItem
        fields = ['id', 'assignment', 'description', 'is_completed', 'completed_at']
        read_only_fields = ('assignment',)


class TaskAssignmentSerializer(serializers.ModelSerializer):
    employee = CompanyEmployeeProfileSerializer(read_only=True)
    employee_id = serializers.PrimaryKeyRelatedField(
        queryset=CompanyEmployeeProfile.objects.all(),
        source='employee',
        write_only=True,
    )
    template_name = serializers.CharField(source='template.name', read_only=True)
    items = TaskAssignmentItemSerializer(many=True, read_only=True)

    class Meta:
        model = TaskAssignment
        fields = ['id', 'employee', 'employee_id', 'template', 'template_name', 'assigned_by', 'assigned_at', 'time_entry', 'is_completed', 'completed_at', 'items']
        read_only_fields = ('assigned_by', 'assigned_at')

    def validate_employee_id(self, value):
        request = self.context.get('request')
        if request and hasattr(request.user, 'company_employeeprofile'):
            user_company = request.user.company_employeeprofile.company
            if value.company != user_company:
                raise serializers.ValidationError('Mitarbeiter gehört nicht zu Ihrem Unternehmen')
        return value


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

    def validate_employee_id(self, value):
        request = self.context.get('request')
        if request and hasattr(request.user, 'company_employeeprofile'):
            user_company = request.user.company_employeeprofile.company
            if value.company != user_company:
                raise serializers.ValidationError('Mitarbeiter gehört nicht zu Ihrem Unternehmen')
        return value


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
