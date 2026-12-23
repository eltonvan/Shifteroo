"""Offline-capable time clock (tablet) and the NFC tag clock (phones)."""
import base64
import ipaddress
import secrets
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .access import MANAGERS, get_membership
from .authentication import DeviceTokenAuthentication
from .base import TenantViewSetMixin
from .models import (
    OFFLINE_PIN_ITERATIONS, CompanyEmployeeProfile, KioskDevice, KioskPunch, Location, Shift,
    TimeEntry, offline_pin_salt,
)
from .permissions import IsTenantMember, require_roles
from .punches import PunchRejected, apply_punch, open_entry
from .reporting_views import paid_hours

# Clock differences below this are not worth correcting.
CLOCK_TOLERANCE = timedelta(minutes=1)
MAX_OFFLINE_AGE = timedelta(days=14)
# A tablet silent for longer no longer vouches for its network address.
TABLET_FRESH = timedelta(hours=24)


class KioskRosterView(APIView):
    """What the tablet keeps so it can work without a connection."""
    authentication_classes = [DeviceTokenAuthentication]
    permission_classes = [IsAuthenticated]
    throttle_classes = []

    @extend_schema(responses={200: None})
    def get(self, request):
        company = request.user.company
        open_since = dict(TimeEntry.objects.filter(
            employee__company=company, employee__location=request.user.location, clock_out__isnull=True, is_void=False,
        ).values_list('employee_id', 'clock_in'))
        # Only this shop's people: a stolen tablet then exposes less.
        employees = CompanyEmployeeProfile.objects.filter(
            company=company, location=request.user.location, user__is_active=True,
        ).exclude(pin_offline='').select_related('user')
        return Response({
            'kdf': {
                'salt': base64.b64encode(offline_pin_salt(company.id)).decode(),
                'iterations': OFFLINE_PIN_ITERATIONS,
            },
            'employees': [{
                'employee_id': e.id,
                'display_name': str(e),
                'verifier': e.pin_offline,
                'clocked_in_at': open_since.get(e.id),
            } for e in employees],
        })


class PunchSerializer(serializers.Serializer):
    client_id = serializers.CharField(max_length=36)
    employee_id = serializers.IntegerField()
    action = serializers.ChoiceField(choices=['IN', 'OUT'])
    at = serializers.DateTimeField()
    break_minutes = serializers.IntegerField(required=False, default=0, min_value=0, max_value=600)


class SyncSerializer(serializers.Serializer):
    sent_at = serializers.DateTimeField()
    punches = PunchSerializer(many=True, max_length=200)


def _record(device, data, offset):
    """Apply one punch exactly once, keeping it even if it cannot be applied."""
    existing = KioskPunch.objects.filter(device=device.device, client_id=data['client_id']).first()
    if existing:
        return existing

    now = timezone.now()
    at = data['at'] + offset
    employee = CompanyEmployeeProfile.objects.filter(
        company=device.company, location=device.location, pk=data['employee_id'],
    ).first()
    punch = KioskPunch(
        company=device.company, location=device.location, device=device.device,
        client_id=data['client_id'], employee=employee, action=data['action'],
        punched_at=at, break_minutes=data['break_minutes'], status='CONFLICT',
    )
    try:
        if not employee:
            raise PunchRejected('Mitarbeiter nicht gefunden')
        if at > now + timedelta(minutes=5) or at < now - MAX_OFFLINE_AGE:
            raise PunchRejected('Zeitpunkt nicht plausibel – Uhr des Tablets prüfen')
        punch.time_entry = apply_punch(employee, data['action'], min(at, now), data['break_minutes'], {
            'source': 'kiosk', 'device_id': device.device.id, 'offline': now - at > timedelta(minutes=2),
        })
        punch.status = 'OK'
    except PunchRejected as rejected:
        punch.message = str(rejected)
    punch.save()
    return punch


class KioskSyncView(APIView):
    authentication_classes = [DeviceTokenAuthentication]
    permission_classes = [IsAuthenticated]
    throttle_classes = []

    @extend_schema(request=SyncSerializer, responses={200: None})
    def post(self, request):
        serializer = SyncSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        offset = timezone.now() - serializer.validated_data['sent_at']
        if abs(offset) < CLOCK_TOLERANCE:
            offset = timedelta(0)
        results = []
        for data in serializer.validated_data['punches']:
            try:
                with transaction.atomic():
                    punch = _record(request.user, data, offset)
            except IntegrityError:
                # The same punch arrived twice at once; the other request recorded it.
                punch = KioskPunch.objects.get(device=request.user.device, client_id=data['client_id'])
            results.append({
                'client_id': punch.client_id, 'status': punch.status,
                'message': punch.message, 'at': punch.punched_at,
            })
        return Response({'results': results})


class KioskPunchSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    location_name = serializers.CharField(source='location.name', read_only=True)

    class Meta:
        model = KioskPunch
        fields = ['id', 'employee', 'employee_name', 'location_name', 'action', 'punched_at',
                  'break_minutes', 'status', 'message', 'resolved']
        read_only_fields = fields

    def get_employee_name(self, obj) -> str:
        return str(obj.employee) if obj.employee else 'Unbekannt'


class KioskPunchViewSet(TenantViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                        viewsets.GenericViewSet):
    """Punches that could not be applied wait here for a manager."""
    queryset = KioskPunch.objects.select_related('employee__user', 'location').order_by('-punched_at', '-id')
    serializer_class = KioskPunchSerializer
    role_policy = {'list': MANAGERS, 'retrieve': MANAGERS, 'resolve': MANAGERS}
    filterset_fields = ['status', 'resolved']

    @extend_schema(request=None, responses={200: KioskPunchSerializer})
    @action(detail=True, methods=['post'])
    def resolve(self, request, pk=None):
        punch = self.get_object()
        punch.resolved = True
        punch.save(update_fields=['resolved'])
        return Response(self.get_serializer(punch).data)


def _network(address):
    ip = ipaddress.ip_address(address)
    if ip.version == 6 and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    # Every IPv6 device has its own address; devices on one network share the /64.
    return ipaddress.ip_network(f'{ip}/{32 if ip.version == 4 else 64}', strict=False)


def _on_shop_network(request, location):
    address = request.META.get('REMOTE_ADDR')
    if not address:
        return False
    tablets = KioskDevice.objects.filter(
        location=location, is_active=True, last_ip__isnull=False,
        last_seen_at__gte=timezone.now() - TABLET_FRESH,
    ).values_list('last_ip', flat=True)
    return any(_network(address) == _network(tablet) for tablet in tablets)


class TapSerializer(serializers.Serializer):
    tag = serializers.CharField(max_length=32)
    action = serializers.ChoiceField(choices=['IN', 'OUT'])
    break_minutes = serializers.IntegerField(required=False, default=0, min_value=0, max_value=600)


@extend_schema(request=TapSerializer, responses={200: None})
@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated, IsTenantMember])
def tap(request):
    """Clock in or out with a personal phone after tapping the shop's NFC tag."""
    profile = get_membership(request).profile
    data = request.query_params if request.method == 'GET' else request.data
    tag = str(data.get('tag') or '')
    location = None
    if tag and profile:
        location = Location.objects.filter(tap_token=tag, company=profile.company).first()
    if not location:
        return Response({'detail': 'Dieser Tag gehört zu keinem Standort Ihres Betriebs.'},
                        status=status.HTTP_404_NOT_FOUND)
    on_site = _on_shop_network(request, location)

    if request.method == 'POST':
        serializer = TapSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not on_site:
            return Response({'detail': 'Bitte verbinden Sie sich mit dem WLAN im Betrieb.'},
                            status=status.HTTP_403_FORBIDDEN)
        try:
            with transaction.atomic():
                apply_punch(profile, serializer.validated_data['action'], timezone.now(),
                            serializer.validated_data['break_minutes'],
                            {'source': 'phone', 'location_id': location.id})
        except PunchRejected as rejected:
            return Response({'detail': str(rejected)}, status=status.HTTP_400_BAD_REQUEST)

    entry = open_entry(profile)
    return Response({
        'location_name': location.name,
        'on_site': on_site,
        'clocked_in_at': entry.clock_in if entry else None,
    })


@extend_schema(responses={200: None})
@api_view(['GET'])
@permission_classes([IsAuthenticated, IsTenantMember, require_roles(MANAGERS)])
def tap_tag(request, location_id):
    """The address to write onto a location's NFC tag."""
    membership = get_membership(request)
    locations = Location.objects.filter(company=membership.company)
    if membership.is_supervisor:
        locations = locations.filter(pk=membership.location.pk)
    location = locations.filter(pk=location_id).first()
    if not location:
        return Response(status=status.HTTP_404_NOT_FOUND)
    if not location.tap_token:
        location.tap_token = secrets.token_urlsafe(18)
        location.save(update_fields=['tap_token'])
    return Response({'tag': location.tap_token})


@extend_schema(responses={200: None})
@api_view(['GET'])
@permission_classes([IsAuthenticated, IsTenantMember])
def my_overview(request):
    """The signed-in person's own shifts, hours and figures, for the phone app."""
    profile = get_membership(request).profile
    if not profile:
        return Response({'detail': 'Kein Mitarbeiterprofil.'}, status=status.HTTP_404_NOT_FOUND)

    today = timezone.localdate()
    week = today - timedelta(days=today.weekday())
    month = today.replace(day=1)
    last_month = (month - timedelta(days=1)).replace(day=1)

    entries = list(TimeEntry.objects.filter(
        employee=profile, is_void=False, clock_in__date__gte=min(last_month, week),
    ).order_by('-clock_in'))
    shifts = list(Shift.objects.filter(
        employee=profile, status='PUBLISHED', start_time__date__gte=min(week, today),
    ).select_related('location').order_by('start_time')[:60])

    def hours(start, end):
        return round(float(sum(
            paid_hours(e) for e in entries
            if e.clock_out and start <= timezone.localdate(e.clock_in) < end
        )), 2)

    next_week, next_month = week + timedelta(days=7), (month + timedelta(days=32)).replace(day=1)
    planned = sum(
        max((s.end_time - s.start_time).total_seconds() - s.break_minutes * 60, 0) / 3600
        for s in shifts if week <= timezone.localdate(s.start_time) < next_week
    )
    month_hours = hours(month, next_month)
    minijob = None
    if profile.contract_type == 'MINIJOB':
        minijob = {
            'earned': round(month_hours * float(profile.hourly_wage), 2),
            'cap': float(profile.minijob_monthly_cap),
        }

    running = open_entry(profile)
    return Response({
        'name': str(profile),
        'clocked_in_at': running.clock_in if running else None,
        'stats': {
            'week_hours': hours(week, next_week),
            'week_planned_hours': round(planned, 2),
            'month_hours': month_hours,
            'last_month_hours': hours(last_month, month),
            'minijob': minijob,
        },
        'shifts': [{
            'id': s.id, 'start_time': s.start_time, 'end_time': s.end_time,
            'break_minutes': s.break_minutes, 'location_name': s.location.name,
        } for s in shifts if s.end_time >= timezone.now()],
        'entries': [{
            'id': e.id, 'clock_in': e.clock_in, 'clock_out': e.clock_out,
            'break_minutes': e.break_minutes, 'status': e.status,
        } for e in entries[:31]],
    })
