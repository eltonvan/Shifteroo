from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from .models import Task, TaskTemplate, TaskTemplateItem, TaskAssignment, TaskAssignmentItem, TimesheetEntry, TimeCard
from .serializers import (
    TaskSerializer, TaskTemplateSerializer, TaskTemplateItemSerializer,
    TaskAssignmentSerializer, TaskAssignmentItemSerializer,
    TimesheetEntrySerializer, TimeCardSerializer,
)
from apps.companies.permissions import IsCompanyMember
from apps.companies.utils import get_user_company


def _is_staff(request):
    return getattr(request.user, 'is_staff', False)


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['status', 'assigned_to', 'frequency']

    def get_queryset(self):
        if _is_staff(self.request):
            return Task.objects.all().select_related('assigned_to__user', 'created_by').order_by('-created_at')
        company = get_user_company(self.request)
        if company:
            return Task.objects.filter(
                assigned_to__company=company
            ).select_related('assigned_to__user', 'created_by').order_by('-created_at')
        return Task.objects.none()

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class TaskTemplateViewSet(viewsets.ModelViewSet):
    serializer_class = TaskTemplateSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        if _is_staff(self.request):
            return TaskTemplate.objects.all().prefetch_related('items').order_by('name')
        company = get_user_company(self.request)
        if company:
            return TaskTemplate.objects.filter(company=company).prefetch_related('items').order_by('name')
        return TaskTemplate.objects.none()

    def perform_create(self, serializer):
        company = get_user_company(self.request)
        serializer.save(company=company, created_by=self.request.user)


class TaskTemplateItemViewSet(viewsets.ModelViewSet):
    serializer_class = TaskTemplateItemSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        if _is_staff(self.request):
            return TaskTemplateItem.objects.all().select_related('template')
        company = get_user_company(self.request)
        if company:
            return TaskTemplateItem.objects.filter(template__company=company).select_related('template')
        return TaskTemplateItem.objects.none()

    def perform_create(self, serializer):
        company = get_user_company(self.request)
        template = serializer.validated_data.get('template')
        if company and template and template.company_id != company.id:
            raise PermissionDenied()
        serializer.save()


class TaskAssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = TaskAssignmentSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        if _is_staff(self.request):
            return TaskAssignment.objects.all().select_related('employee__user', 'template', 'assigned_by').prefetch_related('items').order_by('-assigned_at')
        company = get_user_company(self.request)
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
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        if _is_staff(self.request):
            return TaskAssignmentItem.objects.all().select_related('assignment')
        company = get_user_company(self.request)
        if company:
            return TaskAssignmentItem.objects.filter(
                assignment__employee__company=company
            ).select_related('assignment')
        return TaskAssignmentItem.objects.none()


class TimesheetEntryViewSet(viewsets.ModelViewSet):
    serializer_class = TimesheetEntrySerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['status', 'employee', 'week_start_date']

    def get_queryset(self):
        if _is_staff(self.request):
            return TimesheetEntry.objects.all().select_related('employee__user').order_by('-week_start_date')
        company = get_user_company(self.request)
        if company:
            return TimesheetEntry.objects.filter(
                employee__company=company
            ).select_related('employee__user').order_by('-week_start_date')
        return TimesheetEntry.objects.none()


class TimeCardViewSet(viewsets.ModelViewSet):
    serializer_class = TimeCardSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['employee', 'date', 'timesheet_entry']

    def get_queryset(self):
        if _is_staff(self.request):
            return TimeCard.objects.all().select_related('employee__user', 'timesheet_entry').order_by('-date')
        company = get_user_company(self.request)
        if company:
            return TimeCard.objects.filter(
                employee__company=company
            ).select_related('employee__user', 'timesheet_entry').order_by('-date')
        return TimeCard.objects.none()