from datetime import date, timedelta
from decimal import Decimal
from django.db.models import Sum, Count, F, Q, Value, CharField, DecimalField
from django.db.models.functions import TruncDate, Coalesce
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiParameter
from config.compliance import STATUTORY_DEFAULTS
from .models import Company, Location, CompanyEmployeeProfile, Shift, TimeEntry, AuditLog, KioskDevice, DevicePairingCode
from .serializers import (
    CompanySerializer, LocationSerializer, CompanyEmployeeProfileSerializer,
    ShiftSerializer, TimeEntrySerializer, AuditLogSerializer,
    DevicePairingCodeSerializer, KioskDeviceSerializer,
)
from .permissions import IsCompanyMember
from .utils import get_user_company
from .tenant import get_current_company
import secrets
import string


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


class CompanyViewSet(viewsets.ModelViewSet):
    serializer_class = CompanySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if getattr(user, 'is_staff', False) or getattr(user, 'is_superuser', False):
            return Company.objects.all()
        company = get_user_company(self.request)
        if company:
            return Company.objects.filter(pk=company.pk)
        return Company.objects.none()

    def perform_create(self, serializer):
        if not getattr(self.request.user, 'is_staff', False) and not getattr(self.request.user, 'is_superuser', False):
            raise PermissionDenied('Nur Administratoren können Unternehmen anlegen')
        serializer.save()


class LocationViewSet(viewsets.ModelViewSet):
    serializer_class = LocationSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            Location.objects.all().select_related('company'),
            lambda c: Location.objects.filter(company=c).select_related('company'),
        )


class CompanyEmployeeProfileViewSet(viewsets.ModelViewSet):
    serializer_class = CompanyEmployeeProfileSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            CompanyEmployeeProfile.objects.all().select_related('user', 'location', 'company'),
            lambda c: CompanyEmployeeProfile.objects.filter(company=c).select_related('user', 'location', 'company'),
        )


class ShiftViewSet(viewsets.ModelViewSet):
    serializer_class = ShiftSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['status', 'employee', 'location', 'start_time', 'end_time']
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['start_time', 'end_time', 'status']

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            Shift.objects.all().select_related('employee__user', 'location'),
            lambda c: Shift.objects.filter(employee__company=c).select_related('employee__user', 'location'),
        )


class TimeEntryViewSet(viewsets.ModelViewSet):
    serializer_class = TimeEntrySerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['status', 'employee', 'clock_in', 'clock_out']
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['clock_in', 'clock_out', 'status']

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            TimeEntry.objects.all().select_related('employee__user', 'shift', 'approved_by'),
            lambda c: TimeEntry.objects.filter(employee__company=c).select_related('employee__user', 'shift', 'approved_by'),
        )

    def perform_create(self, serializer):
        instance = serializer.save()
        AuditLog.objects.create(
            time_entry=instance,
            changed_by=self.request.user,
            action='CREATE',
            payload={'clock_in': str(instance.clock_in)},
        )

    def perform_update(self, serializer):
        instance = serializer.save()
        if 'status' in serializer.validated_data and serializer.validated_data['status'] == 'APPROVED':
            instance.approved_by = self.request.user
            instance.save(update_fields=['approved_by'])
        AuditLog.objects.create(
            time_entry=instance,
            changed_by=self.request.user,
            action='UPDATE',
            payload={'updated_fields': list(serializer.validated_data.keys())},
        )

    def perform_destroy(self, instance):
        AuditLog.objects.create(
            time_entry=instance,
            changed_by=self.request.user,
            action='DELETE',
            payload={'clock_in': str(instance.clock_in)},
        )
        instance.delete()

    @extend_schema(
        parameters=[
            OpenApiParameter('date_from', str, OpenApiParameter.QUERY, description='YYYY-MM-DD'),
            OpenApiParameter('date_to', str, OpenApiParameter.QUERY, description='YYYY-MM-DD'),
            OpenApiParameter('employee_id', int, OpenApiParameter.QUERY, required=False),
            _COMPANY_ID_PARAM,
        ],
        responses={200: None},
    )
    @action(detail=False, methods=['get'])
    def compliance(self, request):
        qs = self.get_queryset().filter(clock_in__isnull=False)
        date_from = request.query_params.get('date_from')
        date_to = request.query_params.get('date_to')
        employee_id = request.query_params.get('employee_id')

        if date_from:
            qs = qs.filter(clock_in__date__gte=date_from)
        if date_to:
            qs = qs.filter(clock_in__date__lte=date_to)
        if employee_id:
            qs = qs.filter(employee_id=int(employee_id))

        max_daily = STATUTORY_DEFAULTS['ARBZG_MAX_DAILY_HOURS']
        tier2_thresh = STATUTORY_DEFAULTS['BREAK_TIER_2_THRESHOLD_HOURS']
        tier2_min = STATUTORY_DEFAULTS['BREAK_TIER_2_REQUIRED_MINUTES']
        tier1_thresh = STATUTORY_DEFAULTS['BREAK_TIER_1_THRESHOLD_HOURS']
        tier1_min = STATUTORY_DEFAULTS['BREAK_TIER_1_REQUIRED_MINUTES']
        min_rest = STATUTORY_DEFAULTS['ARBZG_MIN_REST_HOURS']

        entries = list(qs.select_related('employee__user').order_by('employee', 'clock_in'))
        violations = []
        employee_entries = {}
        for e in entries:
            employee_entries.setdefault(e.employee_id, []).append(e)

        for emp_id, emp_entries in employee_entries.items():
            employee = emp_entries[0].employee
            for entry in emp_entries:
                if entry.clock_out:
                    duration = Decimal(str((entry.clock_out - entry.clock_in).total_seconds() / 3600))
                    if duration > max_daily:
                        violations.append({
                            'employee_id': emp_id,
                            'employee_name': str(employee),
                            'entry_id': entry.id,
                            'date': entry.clock_in.date().isoformat(),
                            'violation': f'Max daily hours exceeded: {round(float(duration), 1)}h > {max_daily}h',
                        })
                    if duration > tier2_thresh and entry.break_minutes < tier2_min:
                        violations.append({
                            'employee_id': emp_id,
                            'employee_name': str(employee),
                            'entry_id': entry.id,
                            'date': entry.clock_in.date().isoformat(),
                            'violation': f'Break too short: {entry.break_minutes}min < {tier2_min}min required for >{tier2_thresh}h',
                        })
                    elif duration >= tier1_thresh and entry.break_minutes < tier1_min:
                        violations.append({
                            'employee_id': emp_id,
                            'employee_name': str(employee),
                            'entry_id': entry.id,
                            'date': entry.clock_in.date().isoformat(),
                            'violation': f'Break too short: {entry.break_minutes}min < {tier1_min}min required for >={tier1_thresh}h',
                        })

            for i in range(len(emp_entries) - 1):
                prev = emp_entries[i]
                curr = emp_entries[i + 1]
                if prev.clock_out and curr.clock_in:
                    rest_hours = Decimal(str((curr.clock_in - prev.clock_out).total_seconds() / 3600))
                    if rest_hours < min_rest:
                        violations.append({
                            'employee_id': emp_id,
                            'employee_name': str(employee),
                            'entry_id': curr.id,
                            'date': curr.clock_in.date().isoformat(),
                            'violation': f'Rest period violation: {round(float(rest_hours), 1)}h rest < {min_rest}h minimum',
                        })

        return Response(violations)

    @extend_schema(
        parameters=[
            OpenApiParameter('date_from', str, OpenApiParameter.QUERY, description='YYYY-MM-DD'),
            OpenApiParameter('date_to', str, OpenApiParameter.QUERY, description='YYYY-MM-DD'),
            _COMPANY_ID_PARAM,
        ],
        responses={200: None},
    )
    @action(detail=False, methods=['get'])
    def summary(self, request):
        qs = self.get_queryset()
        date_from = request.query_params.get('date_from')
        date_to = request.query_params.get('date_to')

        if date_from:
            qs = qs.filter(clock_in__date__gte=date_from)
        if date_to:
            qs = qs.filter(clock_in__date__lte=date_to)

        aggregated = qs.annotate(day=TruncDate('clock_in')).values(
            'employee_id', 'day',
            employee_name=F('employee__user__first_name'),
            employee_last=F('employee__user__last_name'),
        ).annotate(
            total_entries=Count('id'),
            total_break_minutes=Coalesce(Sum('break_minutes'), 0, output_field=DecimalField()),
            flagged_count=Count('id', filter=Q(status='FLAGGED')),
            approved_count=Count('id', filter=Q(status='APPROVED')),
        ).order_by('day', 'employee_id')

        per_employee = {}
        for row in aggregated:
            eid = row['employee_id']
            if eid not in per_employee:
                per_employee[eid] = {
                    'employee_id': eid,
                    'employee_name': f"{row['employee_name']} {row['employee_last']}".strip(),
                    'days': [],
                    'total_entries': 0,
                    'total_break_minutes': 0,
                    'total_flagged': 0,
                    'total_approved': 0,
                }
            per_employee[eid]['days'].append(row)
            per_employee[eid]['total_entries'] += row['total_entries']
            per_employee[eid]['total_break_minutes'] += row['total_break_minutes']
            per_employee[eid]['total_flagged'] += row['flagged_count']
            per_employee[eid]['total_approved'] += row['approved_count']

        return Response(list(per_employee.values()))


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AuditLogSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            AuditLog.objects.all().select_related('time_entry', 'changed_by').order_by('-timestamp'),
            lambda c: AuditLog.objects.filter(
                time_entry__employee__company=c
            ).select_related('time_entry', 'changed_by').order_by('-timestamp'),
        )


def generate_pairing_code():
    alphabet = string.ascii_uppercase + string.digits
    return ''.join(secrets.choice(alphabet) for _ in range(6))


class DevicePairingCodeViewSet(viewsets.ModelViewSet):
    serializer_class = DevicePairingCodeSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            DevicePairingCode.objects.all().select_related('location', 'created_by'),
            lambda c: DevicePairingCode.objects.filter(company=c).select_related('location', 'created_by'),
        )

    def perform_create(self, serializer):
        company = get_user_company(self.request)
        serializer.save(
            company=company,
            code=generate_pairing_code(),
            created_by=self.request.user,
            expires_at=timezone.now() + timedelta(minutes=15),
        )


class KioskDeviceViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = KioskDeviceSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        return _resolve_queryset(
            self.request,
            KioskDevice.objects.all().select_related('location'),
            lambda c: KioskDevice.objects.filter(company=c).select_related('location'),
        )