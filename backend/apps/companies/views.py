from datetime import timedelta
import secrets
import string

from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.db.models import Sum, Count, F, Q, ProtectedError, RestrictedError, DecimalField
from django.db.models.functions import TruncDate, Coalesce
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from apps.authentication.models import AuthToken
from apps.authentication.serializers import clear_login_failures
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated, BasePermission
from rest_framework.response import Response
from decimal import Decimal
from drf_spectacular.utils import extend_schema, OpenApiParameter

from config.compliance import minimum_wage
from .access import ALL_ROLES, MANAGERS, OWNERS, OWNER, EMPLOYEE, get_membership
from .base import TenantViewSetMixin
from .models import (
    Company, Location, CompanyEmployeeProfile, Shift, TimeEntry, TimeEntryCorrection,
    AuditLog, KioskDevice, DevicePairingCode,
)
from .params import check_range, parse_date_param
from .permissions import NotReadOnly
from .rules import LOOK_BACK, find_violations, warnings_for
from .serializers import (
    CompanySerializer, LocationSerializer, CompanyEmployeeProfileSerializer,
    ShiftSerializer, TimeEntrySerializer, TimeEntryCorrectionSerializer, AuditLogSerializer,
    DevicePairingCodeSerializer, KioskDeviceSerializer, CORRECTABLE_FIELDS,
    EmployeeInviteSerializer, EmployeeInviteResponseSerializer, OneTimePasswordSerializer, CompanyOnboardingSerializer,
    validate_pin_free, PublishSerializer,
)


_COMPANY_ID_PARAM = OpenApiParameter(
    'company_id', int, OpenApiParameter.QUERY, required=False,
    description='Superuser only: ID of tenant company to masquerade as.',
)


def _crud(read, write):
    return {
        'list': read, 'retrieve': read,
        'create': write, 'update': write, 'partial_update': write, 'destroy': write,
    }


class CompanyPermission(BasePermission):
    """Members read their own company, owners edit it, superusers manage all."""

    def has_permission(self, request, view):
        if request.user.is_superuser:
            return True
        membership = get_membership(request)
        if membership is None or membership.must_change_password:
            return False
        if view.action is None:
            return True
        return membership.role in view.role_policy.get(view.action, ALL_ROLES if view.action == 'metadata' else ())


class CompanyViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                     mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Companies are never deleted through the API. New ones come from onboarding."""
    serializer_class = CompanySerializer
    permission_classes = [IsAuthenticated, CompanyPermission, NotReadOnly]
    role_policy = {
        'list': ALL_ROLES, 'retrieve': ALL_ROLES,
        'update': OWNERS, 'partial_update': OWNERS,
    }

    def get_queryset(self):
        if self.request.user.is_superuser:
            return Company.objects.all().order_by('id')
        membership = get_membership(self.request)
        if not membership:
            return Company.objects.none()
        return Company.objects.filter(pk=membership.company.pk)

    def perform_create(self, serializer):
        if not self.request.user.is_superuser:
            raise PermissionDenied('Nur Administratoren können Unternehmen anlegen')
        serializer.save()


class LocationViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    queryset = Location.objects.select_related('company').order_by('id')
    serializer_class = LocationSerializer
    role_policy = {**_crud(OWNERS, OWNERS), 'list': ALL_ROLES, 'retrieve': ALL_ROLES}

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def scope_employee(self, queryset, membership):
        return queryset.filter(pk=membership.location.pk)

    def perform_create(self, serializer):
        serializer.save(company=self.membership.company)

    def destroy(self, request, *args, **kwargs):
        location = self.get_object()
        try:
            location.delete()
        except (ProtectedError, RestrictedError):
            return Response(
                {'detail': 'Standort hat noch Mitarbeiter oder Schichten.'},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


def _unused_username(email):
    base = email.split('@')[0][:140]
    username, n = base, 1
    while User.objects.filter(username__iexact=username).exists():
        n += 1
        username = f'{base}{n}'
    return username


class CompanyEmployeeProfileViewSet(TenantViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                                    mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Employees are added via `invite` and removed via `deactivate`, never deleted."""
    queryset = CompanyEmployeeProfile.objects.select_related('user', 'location', 'company').order_by('id')
    serializer_class = CompanyEmployeeProfileSerializer
    own_path = 'pk'
    ordering_fields = ['id', 'user__last_name', 'role', 'created_at']
    role_policy = {
        'list': ALL_ROLES, 'retrieve': ALL_ROLES,
        'update': MANAGERS, 'partial_update': MANAGERS,
        'invite': MANAGERS,
        'deactivate': OWNERS, 'reactivate': OWNERS,
        'reset_password': MANAGERS,
    }
    # Someone who left must lose access, and someone locked out must get back in.
    read_only_actions = ('deactivate', 'reset_password')

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def scope_employee(self, queryset, membership):
        return queryset.filter(pk=membership.profile.pk)

    def perform_update(self, serializer):
        membership, target, data = self.membership, serializer.instance, serializer.validated_data
        if membership.is_supervisor:
            if set(data) - {'pin'} or target.role != EMPLOYEE:
                raise PermissionDenied('Schichtleitungen dürfen nur die PIN von Mitarbeitern ändern.')
        own = membership.profile and target.pk == membership.profile.pk
        if own and data.get('role', target.role) != target.role:
            raise PermissionDenied('Die eigene Rolle können Sie nicht ändern.')
        if target.role == OWNER and data.get('role', OWNER) != OWNER and self._is_last_owner(target):
            raise PermissionDenied('Ein Betrieb braucht mindestens einen Inhaber.')
        serializer.save()

    @staticmethod
    def _is_last_owner(profile):
        return not CompanyEmployeeProfile.objects.filter(
            company=profile.company, role=OWNER, user__is_active=True,
        ).exclude(pk=profile.pk).exists()

    @extend_schema(request=EmployeeInviteSerializer, responses={201: EmployeeInviteResponseSerializer})
    @action(detail=False, methods=['post'])
    def invite(self, request):
        membership = self.membership
        if not membership.is_owner and {'role', 'hourly_wage', 'max_hours_per_week'} & set(request.data):
            raise PermissionDenied('Rolle, Lohn und Stunden darf nur der Inhaber festlegen.')

        serializer = EmployeeInviteSerializer(data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        location = data.get('location') or membership.location
        if not location:
            return Response({'location': ['Bitte einen Standort wählen.']}, status=status.HTTP_400_BAD_REQUEST)
        pin = data.get('pin')
        if pin:
            validate_pin_free(membership.company, pin, membership=membership)

        password = secrets.token_urlsafe(9)
        with transaction.atomic():
            user = User.objects.create_user(
                username=data.get('username') or _unused_username(data['email']),
                email=data['email'], password=password,
                first_name=data['first_name'], last_name=data['last_name'],
            )
            profile = CompanyEmployeeProfile(
                user=user, company=membership.company, location=location,
                role=data['role'] if membership.is_owner else EMPLOYEE,
                contract_type=data['contract_type'],
                max_hours_per_week=data.get('max_hours_per_week', 40.0),
                # Supervisors never see wages: start at minimum wage, an owner adjusts.
                hourly_wage=data.get('hourly_wage', minimum_wage()),
                must_change_password=True,
            )
            if pin:
                profile.set_pin(pin)
            profile.save()

        return Response(
            {'employee': self.get_serializer(profile).data, 'one_time_password': password},
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(request=None, responses={200: CompanyEmployeeProfileSerializer})
    @action(detail=True, methods=['post'])
    def deactivate(self, request, pk=None):
        profile = self.get_object()
        if self.membership.profile and profile.pk == self.membership.profile.pk:
            raise PermissionDenied('Sich selbst können Sie nicht deaktivieren.')
        if profile.role == OWNER and self._is_last_owner(profile):
            raise PermissionDenied('Ein Betrieb braucht mindestens einen Inhaber.')
        with transaction.atomic():
            profile.user.is_active = False
            profile.user.save(update_fields=['is_active'])
            AuthToken.objects.filter(user=profile.user).delete()
            # Nobody is left to clock out: a manager has to settle it.
            TimeEntry.objects.filter(employee=profile, clock_out__isnull=True, is_void=False).update(status='FLAGGED')
            # Otherwise the plan would count on someone who no longer comes.
            Shift.objects.filter(employee=profile, start_time__gt=timezone.now(), timeentry__isnull=True).delete()
            profile.clear_pin()
            profile.save(update_fields=['pin_hash', 'pin_lookup', 'pin_offline', 'pin_set_at', 'updated_at'])
        return Response(self.get_serializer(profile).data)

    @extend_schema(request=None, responses={200: OneTimePasswordSerializer})
    @action(detail=True, methods=['post'], url_path='reset-password')
    def reset_password(self, request, pk=None):
        """A new one-time password for someone who cannot use the email link (no address, no access)."""
        profile = self.get_object()
        membership = self.membership
        if membership.profile and profile.pk == membership.profile.pk:
            raise PermissionDenied('Ihr eigenes Passwort ändern Sie unter Profil.')
        if membership.is_supervisor and profile.role != EMPLOYEE:
            raise PermissionDenied('Schichtleitungen dürfen nur Passwörter von Mitarbeitern zurücksetzen.')
        if not profile.user.is_active:
            raise ValidationError({'detail': 'Dieses Konto ist deaktiviert.'})
        password = secrets.token_urlsafe(9)
        with transaction.atomic():
            profile.user.set_password(password)
            profile.user.save(update_fields=['password'])
            profile.must_change_password = True
            profile.save(update_fields=['must_change_password', 'updated_at'])
            AuthToken.objects.filter(user=profile.user).delete()
        clear_login_failures(profile.user.username)
        return Response({'one_time_password': password})

    @extend_schema(request=None, responses={200: CompanyEmployeeProfileSerializer})
    @action(detail=True, methods=['post'])
    def reactivate(self, request, pk=None):
        profile = self.get_object()
        profile.user.is_active = True
        profile.user.save(update_fields=['is_active'])
        return Response(self.get_serializer(profile).data)


class ShiftViewSet(TenantViewSetMixin, viewsets.ModelViewSet):
    queryset = Shift.objects.select_related('employee__user', 'location').order_by('start_time', 'id')
    serializer_class = ShiftSerializer
    own_path = 'employee'
    role_policy = {**_crud(MANAGERS, MANAGERS), 'list': ALL_ROLES, 'retrieve': ALL_ROLES, 'publish': MANAGERS}
    filterset_fields = {
        'status': ['exact'], 'employee': ['exact'], 'location': ['exact'],
        'start_time': ['exact', 'gte', 'lt'], 'end_time': ['exact', 'gte', 'lt'],
    }
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['start_time', 'end_time', 'status']

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def scope_employee(self, queryset, membership):
        return queryset.filter(employee=membership.profile, status='PUBLISHED')

    def _with_warnings(self, response):
        """Adds what the plan breaks (rest between days), so the manager can still change it."""
        shift = Shift.objects.get(pk=response.data['id'])
        around = Shift.objects.filter(
            employee=shift.employee_id, start_time__gte=shift.start_time - LOOK_BACK,
            start_time__lte=shift.start_time + LOOK_BACK).select_related('employee__user')
        # The rules are written for recorded time; a plan is checked as if it had been worked.
        planned = [TimeEntry(id=s.id, employee=s.employee, clock_in=s.start_time, clock_out=s.end_time,
                             break_minutes=s.break_minutes) for s in around]
        response.data['warnings'] = warnings_for(planned, shift.start_time)
        return response

    def create(self, request, *args, **kwargs):
        return self._with_warnings(super().create(request, *args, **kwargs))

    def update(self, request, *args, **kwargs):
        return self._with_warnings(super().update(request, *args, **kwargs))

    @extend_schema(request=PublishSerializer, responses={200: None})
    @action(detail=False, methods=['post'])
    def publish(self, request):
        """Publish all drafts starting inside the window that the caller manages."""
        window = PublishSerializer(data=request.data)
        window.is_valid(raise_exception=True)
        published = self.filter_queryset(self.get_queryset()).filter(
            status='DRAFT',
            start_time__gte=window.validated_data['start'],
            start_time__lt=window.validated_data['end'],
        ).update(status='PUBLISHED', updated_at=timezone.now())
        return Response({'published': published})

    def destroy(self, request, *args, **kwargs):
        shift = self.get_object()
        try:
            shift.delete()
        except RestrictedError:
            return Response(
                {'detail': 'Zu dieser Schicht gibt es erfasste Zeiten.'},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


def _json_value(value):
    if value is None or isinstance(value, (int, str)):
        return value
    if hasattr(value, 'pk'):
        return value.pk
    return value.isoformat()


class TimeEntryViewSet(TenantViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                       mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Entries are corrected, never deleted."""
    queryset = TimeEntry.objects.select_related('employee__user', 'shift', 'approved_by').order_by('-clock_in', '-id')
    serializer_class = TimeEntrySerializer
    own_path = 'employee'
    role_policy = {
        'list': ALL_ROLES, 'retrieve': ALL_ROLES, 'compliance': ALL_ROLES, 'summary': ALL_ROLES,
        'create': MANAGERS, 'update': MANAGERS, 'partial_update': MANAGERS,
    }
    filterset_fields = {
        'status': ['exact'], 'employee': ['exact'], 'is_void': ['exact'],
        'clock_in': ['exact', 'gte', 'lt'], 'clock_out': ['exact', 'gte', 'lt'],
    }
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['clock_in', 'clock_out', 'status']

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def _with_warnings(self, response):
        """Adds the working-time rules the saved time breaks. It is saved all the same."""
        entry = TimeEntry.objects.get(pk=response.data['id'])
        around = TimeEntry.objects.filter(
            employee=entry.employee_id, is_void=False, clock_in__gte=entry.clock_in - LOOK_BACK,
            clock_in__lte=entry.clock_in + LOOK_BACK).select_related('employee__user')
        response.data['warnings'] = [] if entry.is_void else warnings_for(around, entry.clock_in)
        return response

    def create(self, request, *args, **kwargs):
        return self._with_warnings(super().create(request, *args, **kwargs))

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        # Waits for a clock-out of the same person that is being saved, instead of overwriting it.
        CompanyEmployeeProfile.objects.select_for_update().get(pk=self.get_object().employee_id)
        return self._with_warnings(super().update(request, *args, **kwargs))

    def _check_may_manage(self, employee):
        if self.membership.is_supervisor and employee.role != EMPLOYEE:
            raise PermissionDenied('Schichtleitungen dürfen nur Zeiten von Mitarbeitern ändern oder freigeben.')

    def _record_correction(self, entry, reason, changes):
        TimeEntryCorrection.objects.create(
            time_entry=entry, corrected_by=self.request.user, reason=reason, changes=changes,
        )

    @transaction.atomic
    def perform_create(self, serializer):
        self._check_may_manage(serializer.validated_data['employee'])
        reason = serializer.validated_data.pop('reason')
        approved = serializer.validated_data.get('status') == 'APPROVED'
        instance = serializer.save(approved_by=self.request.user if approved else None)
        self._record_correction(instance, reason, {
            name: {'old': None, 'new': _json_value(getattr(instance, name))} for name in CORRECTABLE_FIELDS
        })
        AuditLog.objects.create(
            time_entry=instance,
            changed_by=self.request.user,
            action='CREATE',
            payload={'clock_in': str(instance.clock_in)},
        )

    @transaction.atomic
    def perform_update(self, serializer):
        entry, data = serializer.instance, serializer.validated_data
        self._check_may_manage(entry.employee)
        reason = data.pop('reason', '')
        changes = {
            name: {'old': _json_value(getattr(entry, name)), 'new': _json_value(data[name])}
            for name in CORRECTABLE_FIELDS
            if name in data and data[name] != getattr(entry, name)
        }

        old_status = entry.status
        extra = {}
        # A full update (PUT) repeats the stored status: that is no new decision.
        status_changed = 'status' in data and data['status'] != entry.status
        if changes and not status_changed:
            # A previous approval does not cover the corrected values.
            extra = {'status': 'PENDING', 'approved_by': None}
        elif status_changed:
            extra = {'approved_by': self.request.user if data['status'] == 'APPROVED' else None}
        instance = serializer.save(**extra)

        if changes:
            self._record_correction(instance, reason, changes)
        AuditLog.objects.create(
            time_entry=instance,
            changed_by=self.request.user,
            action='UPDATE',
            payload={'updated_fields': list(data.keys()),
                     **({'status': {'old': old_status, 'new': instance.status}} if old_status != instance.status else {})},
        )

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
        qs = self.get_queryset().filter(clock_in__isnull=False, is_void=False)
        date_from = request.query_params.get('date_from')
        date_to = request.query_params.get('date_to')
        employee_id = request.query_params.get('employee_id')

        if date_from and date_to:
            check_range(parse_date_param(date_from, 'date_from'), parse_date_param(date_to, 'date_to'))
        since = parse_date_param(date_from, 'date_from') if date_from else None
        if since:
            qs = qs.filter(clock_in__date__gte=since - LOOK_BACK)
        if date_to:
            qs = qs.filter(clock_in__date__lte=parse_date_param(date_to, 'date_to'))
        if employee_id:
            if not employee_id.isdigit():
                raise ValidationError({'employee_id': 'Muss eine Zahl sein.'})
            qs = qs.filter(employee_id=employee_id)

        entries = qs.select_related('employee__user').order_by('employee', 'clock_in')
        return Response(find_violations(entries, since))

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
        qs = self.get_queryset().filter(is_void=False)
        date_from = request.query_params.get('date_from')
        date_to = request.query_params.get('date_to')

        if date_from and date_to:
            check_range(parse_date_param(date_from, 'date_from'), parse_date_param(date_to, 'date_to'))
        if date_from:
            qs = qs.filter(clock_in__date__gte=parse_date_param(date_from, 'date_from'))
        if date_to:
            qs = qs.filter(clock_in__date__lte=parse_date_param(date_to, 'date_to'))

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


class AuditLogViewSet(TenantViewSetMixin, viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.select_related('time_entry', 'changed_by').order_by('-timestamp', '-id')
    serializer_class = AuditLogSerializer
    role_policy = {'list': MANAGERS, 'retrieve': MANAGERS}

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


class TimeEntryCorrectionViewSet(TenantViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """Separate log of every manual change to recorded time."""
    queryset = TimeEntryCorrection.objects.select_related('time_entry__employee__user', 'corrected_by')
    serializer_class = TimeEntryCorrectionSerializer
    own_path = 'time_entry__employee'  # people may see changes to their own hours
    role_policy = {'list': ALL_ROLES, 'retrieve': ALL_ROLES}
    filterset_fields = {
        'time_entry': ['exact'], 'time_entry__employee': ['exact'],
        'time_entry__clock_in': ['gte', 'lt'],
    }

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


def generate_pairing_code():
    alphabet = string.ascii_uppercase + string.digits
    return ''.join(secrets.choice(alphabet) for _ in range(6))


class DevicePairingCodeViewSet(TenantViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                               mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    queryset = DevicePairingCode.objects.select_related('location', 'created_by').order_by('-created_at', '-id')
    serializer_class = DevicePairingCodeSerializer
    role_policy = {'list': MANAGERS, 'retrieve': MANAGERS, 'create': MANAGERS, 'destroy': MANAGERS}
    read_only_actions = ('create', 'destroy')  # a broken tablet must be replaceable: clocking goes on

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(
            company=self.membership.company,
            code=generate_pairing_code(),
            created_by=self.request.user,
            expires_at=timezone.now() + timedelta(minutes=15),
        )


class KioskDeviceViewSet(TenantViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                         mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Rename or revoke. Devices are created by pairing."""
    queryset = KioskDevice.objects.select_related('location').order_by('-paired_at', '-id')
    serializer_class = KioskDeviceSerializer
    role_policy = {'list': MANAGERS, 'retrieve': MANAGERS, 'update': MANAGERS, 'partial_update': MANAGERS}
    read_only_actions = ('update', 'partial_update')  # a lost tablet must be revocable

    @extend_schema(parameters=[_COMPANY_ID_PARAM])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def perform_update(self, serializer):
        reactivates = serializer.validated_data.get('is_active') and not serializer.instance.is_active
        if reactivates and not self.membership.is_owner:
            raise PermissionDenied('Ein gesperrtes Gerät darf nur der Inhaber wieder freigeben.')
        serializer.save()


@extend_schema(request=CompanyOnboardingSerializer, responses={201: CompanySerializer})
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def onboard_company(request):
    """A new account creates its company and first location, and becomes owner."""
    already = Response({'detail': 'Dieses Konto gehört schon zu einem Betrieb.'}, status=status.HTTP_409_CONFLICT)
    if request.user.is_superuser or CompanyEmployeeProfile.objects.filter(user=request.user).exists():
        return already

    serializer = CompanyOnboardingSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = dict(serializer.validated_data)
    location_data = data.pop('location')
    try:
        with transaction.atomic():
            company = Company.objects.create(**data)
            location = Location.objects.create(company=company, **location_data)
            CompanyEmployeeProfile.objects.create(
                user=request.user, company=company, location=location, role=OWNER,
                contract_type='FULL_TIME', hourly_wage=minimum_wage(),
            )
    except IntegrityError:
        return already
    return Response(CompanySerializer(company).data, status=status.HTTP_201_CREATED)
