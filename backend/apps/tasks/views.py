from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema, OpenApiParameter
from .models import Task, TaskTemplate, TaskTemplateItem, TaskAssignment, TaskAssignmentItem, TimesheetEntry, TimeCard
from .serializers import (
    TaskSerializer, TaskTemplateSerializer, TaskTemplateItemSerializer,
    TaskAssignmentSerializer, TaskAssignmentItemSerializer,
    TimesheetEntrySerializer, TimeCardSerializer,
)
from apps.companies.permissions import IsCompanyMember
from apps.companies.tenant import get_current_company


_COMPANY_ID_PARAM = OpenApiParameter(
    'company_id', int, OpenApiParameter.QUERY, required=False,
    description='Superuser only: ID of tenant company to masquerade as.',
)


def _resolve_queryset(request, base_qs, company_filter):
    company = get_current_company(request)
    if company:
        return company_filter(company)
    if getattr(request.user, 'is_superuser', False) or getattr(request.user, 'is_staff', False):
        return base_qs
    return base_qs.none()


def _company_for_create(request):
    company = get_current_company(request, required=True)
    return company


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['status', 'assigned_to', 'frequency']

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            Task.objects.all().select_related('assigned_to__user', 'created_by').order_by('-created_at'),
            lambda c: Task.objects.filter(assigned_to__company=c).select_related('assigned_to__user', 'created_by').order_by('-created_at'),
        )

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class TaskTemplateViewSet(viewsets.ModelViewSet):
    serializer_class = TaskTemplateSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            TaskTemplate.objects.all().prefetch_related('items').order_by('name'),
            lambda c: TaskTemplate.objects.filter(company=c).prefetch_related('items').order_by('name'),
        )

    def perform_create(self, serializer):
        company = _company_for_create(self.request)
        serializer.save(company=company, created_by=self.request.user)


class TaskTemplateItemViewSet(viewsets.ModelViewSet):
    serializer_class = TaskTemplateItemSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            TaskTemplateItem.objects.all().select_related('template'),
            lambda c: TaskTemplateItem.objects.filter(template__company=c).select_related('template'),
        )

    def perform_create(self, serializer):
        company = get_current_company(self.request)
        template = serializer.validated_data.get('template')
        if company and template and template.company_id != company.id:
            raise PermissionDenied()
        serializer.save()


class TaskAssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = TaskAssignmentSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            TaskAssignment.objects.all().select_related('employee__user', 'template', 'assigned_by').prefetch_related('items').order_by('-assigned_at'),
            lambda c: TaskAssignment.objects.filter(employee__company=c).select_related('employee__user', 'template', 'assigned_by').prefetch_related('items').order_by('-assigned_at'),
        )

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

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            TaskAssignmentItem.objects.all().select_related('assignment'),
            lambda c: TaskAssignmentItem.objects.filter(assignment__employee__company=c).select_related('assignment'),
        )


class TimesheetEntryViewSet(viewsets.ModelViewSet):
    serializer_class = TimesheetEntrySerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['status', 'employee', 'week_start_date']

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            TimesheetEntry.objects.all().select_related('employee__user').order_by('-week_start_date'),
            lambda c: TimesheetEntry.objects.filter(employee__company=c).select_related('employee__user').order_by('-week_start_date'),
        )


class TimeCardViewSet(viewsets.ModelViewSet):
    serializer_class = TimeCardSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['employee', 'date', 'timesheet_entry']

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            TimeCard.objects.all().select_related('employee__user', 'timesheet_entry').order_by('-date'),
            lambda c: TimeCard.objects.filter(employee__company=c).select_related('employee__user', 'timesheet_entry').order_by('-date'),
        )