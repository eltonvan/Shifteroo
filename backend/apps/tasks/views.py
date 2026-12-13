from rest_framework import mixins, viewsets
from rest_framework.exceptions import PermissionDenied
from drf_spectacular.utils import extend_schema, OpenApiParameter

from apps.companies.access import ALL_ROLES, MANAGERS, OWNERS
from apps.companies.base import TenantViewSetMixin
from .models import Task, TaskTemplate, TaskTemplateItem, TaskAssignment, TaskAssignmentItem, TimesheetEntry, TimeCard
from .serializers import (
    TaskSerializer, TaskTemplateSerializer, TaskTemplateItemSerializer,
    TaskAssignmentSerializer, TaskAssignmentItemSerializer,
    TimesheetEntrySerializer, TimeCardSerializer,
)


_COMPANY_ID_PARAM = OpenApiParameter(
    'company_id', int, OpenApiParameter.QUERY, required=False,
    description='Superuser only: ID of tenant company to masquerade as.',
)


def _policy(read, write, update=None, destroy=None):
    update = update or write
    return {
        'list': read, 'retrieve': read, 'create': write,
        'update': update, 'partial_update': update, 'destroy': destroy or write,
    }


class _Base(TenantViewSetMixin, viewsets.ModelViewSet):
    # Fields an employee may change on their own rows.
    employee_writable = frozenset()

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def perform_update(self, serializer):
        if self.membership.is_employee and set(serializer.validated_data) - self.employee_writable:
            raise PermissionDenied(f'You may only change: {", ".join(sorted(self.employee_writable))}')
        serializer.save()


class TaskViewSet(_Base):
    queryset = Task.objects.select_related('assigned_to__user', 'assigned_to__location', 'created_by').order_by('-created_at', '-id')
    serializer_class = TaskSerializer
    own_path = 'assigned_to'
    employee_writable = frozenset({'status'})
    role_policy = _policy(ALL_ROLES, MANAGERS, update=ALL_ROLES)
    filterset_fields = ['status', 'assigned_to', 'frequency']

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class TaskTemplateViewSet(_Base):
    queryset = TaskTemplate.objects.prefetch_related('items').order_by('name', 'id')
    serializer_class = TaskTemplateSerializer
    # Deleting cascades to assignments at every location.
    role_policy = _policy(MANAGERS, MANAGERS, destroy=OWNERS)

    def perform_create(self, serializer):
        serializer.save(company=self.membership.company, created_by=self.request.user)


class TaskTemplateItemViewSet(_Base):
    queryset = TaskTemplateItem.objects.select_related('template').order_by('template', 'order', 'id')
    serializer_class = TaskTemplateItemSerializer
    role_policy = _policy(MANAGERS, MANAGERS)


class TaskAssignmentViewSet(_Base):
    queryset = TaskAssignment.objects.select_related(
        'employee__user', 'employee__location', 'template', 'assigned_by',
    ).prefetch_related('items').order_by('-assigned_at', '-id')
    serializer_class = TaskAssignmentSerializer
    own_path = 'employee'
    employee_writable = frozenset({'is_completed'})
    role_policy = _policy(ALL_ROLES, MANAGERS, update=ALL_ROLES)

    def perform_create(self, serializer):
        assignment = serializer.save(assigned_by=self.request.user)
        template = serializer.validated_data.get('template')
        if template:
            for item in template.items.all():
                TaskAssignmentItem.objects.create(
                    assignment=assignment,
                    description=item.description,
                )


class TaskAssignmentItemViewSet(TenantViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                                mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Items are created from a template when it is assigned."""
    queryset = TaskAssignmentItem.objects.select_related('assignment').order_by('assignment', 'id')
    serializer_class = TaskAssignmentItemSerializer
    own_path = 'assignment__employee'
    role_policy = {
        'list': ALL_ROLES, 'retrieve': ALL_ROLES,
        'update': ALL_ROLES, 'partial_update': ALL_ROLES, 'destroy': MANAGERS,
    }

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def perform_update(self, serializer):
        if self.membership.is_employee and set(serializer.validated_data) - {'is_completed'}:
            raise PermissionDenied('You may only change: is_completed')
        serializer.save()


class TimesheetEntryViewSet(_Base):
    queryset = TimesheetEntry.objects.select_related('employee__user', 'employee__location').order_by('-week_start_date', '-id')
    serializer_class = TimesheetEntrySerializer
    own_path = 'employee'
    role_policy = _policy(ALL_ROLES, OWNERS)
    filterset_fields = ['status', 'employee', 'week_start_date']


class TimeCardViewSet(_Base):
    queryset = TimeCard.objects.select_related('employee__user', 'employee__location', 'timesheet_entry').order_by('-date', '-id')
    serializer_class = TimeCardSerializer
    own_path = 'employee'
    role_policy = _policy(ALL_ROLES, OWNERS)
    filterset_fields = ['employee', 'date', 'timesheet_entry']
