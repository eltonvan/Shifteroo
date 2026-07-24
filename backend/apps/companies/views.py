import secrets
import string
from datetime import timedelta
from rest_framework import viewsets, status
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from django.utils import timezone
from .models import Company, Location, CompanyEmployeeProfile, Shift, TimeEntry, AuditLog, KioskDevice, DevicePairingCode
from .serializers import (
    CompanySerializer, LocationSerializer, CompanyEmployeeProfileSerializer,
    ShiftSerializer, TimeEntrySerializer, AuditLogSerializer,
    KioskPairInputSerializer, KioskPairResponseSerializer,
    KioskIdentifyInputSerializer, KioskIdentifyResponseSerializer,
    KioskClockInputSerializer, KioskClockResponseSerializer,
    DevicePairingCodeSerializer, KioskDeviceSerializer,
)
from apps.tasks.models import TaskAssignment, TaskAssignmentItem
from apps.tasks.serializers import TaskAssignmentSerializer
from .permissions import IsCompanyMember
from .authentication import DeviceTokenAuthentication, KioskDeviceUser
from .throttling import KioskIdentifyThrottle


def _get_user_company(request):
    profile = getattr(request.user, 'company_employeeprofile', None)
    return profile.company if profile else None


class CompanyViewSet(viewsets.ModelViewSet):
    queryset = Company.objects.all()
    serializer_class = CompanySerializer


class LocationViewSet(viewsets.ModelViewSet):
    serializer_class = LocationSerializer

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return Location.objects.filter(company=company).select_related('company')
        return Location.objects.none()


class CompanyEmployeeProfileViewSet(viewsets.ModelViewSet):
    serializer_class = CompanyEmployeeProfileSerializer

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return CompanyEmployeeProfile.objects.filter(
                company=company
            ).select_related('user', 'location', 'company')
        return CompanyEmployeeProfile.objects.none()


class ShiftViewSet(viewsets.ModelViewSet):
    serializer_class = ShiftSerializer
    filterset_fields = ['status', 'employee', 'location', 'start_time', 'end_time']
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['start_time', 'end_time', 'status']

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return Shift.objects.filter(
                employee__company=company
            ).select_related('employee__user', 'location')
        return Shift.objects.none()


class TimeEntryViewSet(viewsets.ModelViewSet):
    serializer_class = TimeEntrySerializer
    filterset_fields = ['status', 'employee', 'clock_in', 'clock_out']
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['clock_in', 'clock_out', 'status']

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return TimeEntry.objects.filter(
                employee__company=company
            ).select_related('employee__user', 'shift', 'approved_by')
        return TimeEntry.objects.none()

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


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return AuditLog.objects.filter(
                time_entry__employee__company=company
            ).select_related('time_entry', 'changed_by').order_by('-timestamp')
        return AuditLog.objects.none()


def _generate_pairing_code():
    alphabet = string.ascii_uppercase + string.digits
    return ''.join(secrets.choice(alphabet) for _ in range(6))


def _find_employee_by_pin(company, pin):
    employees = CompanyEmployeeProfile.objects.filter(
        company=company,
    ).exclude(pin_hash='').select_related('user')
    for emp in employees:
        if emp.check_pin(pin):
            return emp
    return None


class KioskPairView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = KioskPairInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        code_str = serializer.validated_data['code']

        try:
            code = DevicePairingCode.objects.get(code=code_str)
        except DevicePairingCode.DoesNotExist:
            return Response({'error': 'Ungültiger Kopplungscode'}, status=status.HTTP_404_NOT_FOUND)

        if not code.is_valid:
            return Response({'error': 'Kopplungscode abgelaufen oder bereits verwendet'}, status=status.HTTP_400_BAD_REQUEST)

        device_token = secrets.token_hex(32)
        device = KioskDevice.objects.create(
            company=code.company,
            location=code.location,
            name=f'Gerät ({code.location.name})',
            device_token=device_token,
        )

        code.used_at = timezone.now()
        code.save(update_fields=['used_at'])

        return Response(KioskPairResponseSerializer({
            'device_token': device_token,
            'company_name': code.company.name,
            'location_name': code.location.name,
            'company_id': code.company.id,
            'location_id': code.location.id,
        }).data, status=status.HTTP_201_CREATED)


class KioskIdentifyView(APIView):
    authentication_classes = [DeviceTokenAuthentication]
    permission_classes = [IsAuthenticated]
    throttle_classes = [KioskIdentifyThrottle]

    def post(self, request):
        serializer = KioskIdentifyInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        device_user = request.user
        company = device_user.company
        pin = serializer.validated_data['pin']

        employee = _find_employee_by_pin(company, pin)
        if not employee:
            return Response({'error': 'Ungültige PIN'}, status=status.HTTP_401_UNAUTHORIZED)

        open_entry = TimeEntry.objects.filter(
            employee=employee,
            clock_out__isnull=True,
        ).first()

        state = 'clocked_in' if open_entry else 'clocked_out'

        return Response(KioskIdentifyResponseSerializer({
            'employee_id': employee.id,
            'display_name': str(employee),
            'state': state,
            'open_entry_id': open_entry.id if open_entry else None,
            'clocked_in_at': open_entry.clock_in if open_entry else None,
        }).data)


class KioskClockInView(APIView):
    authentication_classes = [DeviceTokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = KioskClockInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        device_user = request.user
        company = device_user.company

        try:
            employee = CompanyEmployeeProfile.objects.get(
                id=serializer.validated_data['employee_id'],
                company=company,
            )
        except CompanyEmployeeProfile.DoesNotExist:
            return Response({'error': 'Mitarbeiter nicht gefunden'}, status=status.HTTP_404_NOT_FOUND)

        if not employee.pin_hash:
            return Response({'error': 'Mitarbeiter hat keine PIN'}, status=status.HTTP_400_BAD_REQUEST)

        open_entry = TimeEntry.objects.filter(
            employee=employee,
            clock_out__isnull=True,
        ).first()
        if open_entry:
            return Response({'error': 'Mitarbeiter ist bereits eingestempelt'}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        entry = TimeEntry.objects.create(
            employee=employee,
            clock_in=now,
            status='PENDING',
        )

        AuditLog.objects.create(
            time_entry=entry,
            changed_by=None,
            action='CREATE',
            payload={
                'clock_in': str(now),
                'source': 'kiosk',
                'device_id': device_user.device.id,
            },
        )

        return Response(KioskClockResponseSerializer(entry).data, status=status.HTTP_201_CREATED)


class KioskClockOutView(APIView):
    authentication_classes = [DeviceTokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = KioskClockInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        device_user = request.user
        company = device_user.company

        try:
            employee = CompanyEmployeeProfile.objects.get(
                id=serializer.validated_data['employee_id'],
                company=company,
            )
        except CompanyEmployeeProfile.DoesNotExist:
            return Response({'error': 'Mitarbeiter nicht gefunden'}, status=status.HTTP_404_NOT_FOUND)

        try:
            entry = TimeEntry.objects.get(
                employee=employee,
                clock_out__isnull=True,
            )
        except TimeEntry.DoesNotExist:
            return Response({'error': 'Keine offene Buchung zum Ausstempeln'}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        entry.clock_out = now
        entry.save(update_fields=['clock_out'])

        AuditLog.objects.create(
            time_entry=entry,
            changed_by=None,
            action='UPDATE',
            payload={
                'clock_out': str(now),
                'source': 'kiosk',
                'device_id': device_user.device.id,
            },
        )

        return Response(KioskClockResponseSerializer(entry).data)


class KioskTodosView(APIView):
    authentication_classes = [DeviceTokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee_id = request.query_params.get('employee_id')
        if not employee_id:
            return Response({'error': 'employee_id erforderlich'}, status=status.HTTP_400_BAD_REQUEST)

        device_user = request.user
        company = device_user.company

        try:
            employee = CompanyEmployeeProfile.objects.get(id=employee_id, company=company)
        except CompanyEmployeeProfile.DoesNotExist:
            return Response({'error': 'Mitarbeiter nicht gefunden'}, status=status.HTTP_404_NOT_FOUND)

        assignments = TaskAssignment.objects.filter(
            employee=employee,
            is_completed=False,
        ).prefetch_related('items').select_related('template')

        return Response(TaskAssignmentSerializer(assignments, many=True).data)


class DevicePairingCodeViewSet(viewsets.ModelViewSet):
    serializer_class = DevicePairingCodeSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return DevicePairingCode.objects.filter(company=company).select_related('location', 'created_by')
        return DevicePairingCode.objects.none()

    def perform_create(self, serializer):
        company = _get_user_company(self.request)
        serializer.save(
            company=company,
            code=_generate_pairing_code(),
            created_by=self.request.user,
            expires_at=timezone.now() + timedelta(minutes=15),
        )


class KioskDeviceViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = KioskDeviceSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        company = _get_user_company(self.request)
        if company:
            return KioskDevice.objects.filter(company=company).select_related('location')
        return KioskDevice.objects.none()
