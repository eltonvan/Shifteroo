from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import Task, TaskTemplate, TaskTemplateItem, TaskAssignment, TaskAssignmentItem, TimesheetEntry, TimeCard
from .serializers import (
    TaskSerializer, TaskTemplateSerializer, TaskTemplateItemSerializer,
    TaskAssignmentSerializer, TaskAssignmentItemSerializer,
    TimesheetEntrySerializer, TimeCardSerializer,
)
from apps.companies.authentication import DeviceTokenAuthentication


def _get_user_company(request):
    profile = getattr(request.user, 'company_employeeprofile', None)
    return profile.company if profile else None


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer
    filterset_fields = ['status', 'assigned_to', 'frequency']

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return Task.objects.filter(
                assigned_to__company=company
            ).select_related('assigned_to__user', 'created_by').order_by('-created_at')
        return Task.objects.none()

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class TaskTemplateViewSet(viewsets.ModelViewSet):
    serializer_class = TaskTemplateSerializer

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return TaskTemplate.objects.filter(company=company).prefetch_related('items').order_by('name')
        return TaskTemplate.objects.none()

    def perform_create(self, serializer):
        company = _get_user_company(self.request)
        serializer.save(company=company, created_by=self.request.user)


class TaskTemplateItemViewSet(viewsets.ModelViewSet):
    serializer_class = TaskTemplateItemSerializer

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return TaskTemplateItem.objects.filter(template__company=company).select_related('template')
        return TaskTemplateItem.objects.none()

    def perform_create(self, serializer):
        serializer.save()


class TaskAssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = TaskAssignmentSerializer

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return TaskAssignment.objects.filter(
                employee__company=company
            ).select_related('employee__user', 'template', 'assigned_by').prefetch_related('items').order_by('-assigned_at')
        return TaskAssignment.objects.none()

    def perform_create(self, serializer):
        assignment = serializer.save(assigned_by=self.request.user)
        template = serializer.validated_data.get('template')
        if template:
            for item in template.items.all():
                TaskAssignmentItem.objects.create(
                    assignment=assignment,
                    description=item.description,
                )


class TaskAssignmentItemViewSet(viewsets.ModelViewSet):
    serializer_class = TaskAssignmentItemSerializer

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return TaskAssignmentItem.objects.filter(
                assignment__employee__company=company
            ).select_related('assignment')
        return TaskAssignmentItem.objects.none()


class TimesheetEntryViewSet(viewsets.ModelViewSet):
    serializer_class = TimesheetEntrySerializer
    filterset_fields = ['status', 'employee', 'week_start_date']

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return TimesheetEntry.objects.filter(
                employee__company=company
            ).select_related('employee__user').order_by('-week_start_date')
        return TimesheetEntry.objects.none()


class TimeCardViewSet(viewsets.ModelViewSet):
    serializer_class = TimeCardSerializer
    filterset_fields = ['employee', 'date', 'timesheet_entry']

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return TimeCard.objects.filter(
                employee__company=company
            ).select_related('employee__user', 'timesheet_entry').order_by('-date')
        return TimeCard.objects.none()
