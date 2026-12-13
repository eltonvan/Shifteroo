import secrets
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from django.utils import timezone
from .models import CompanyEmployeeProfile, TimeEntry, AuditLog, KioskDevice, DevicePairingCode
from drf_spectacular.utils import extend_schema, OpenApiParameter
from .serializers import (
    KioskPairInputSerializer, KioskPairResponseSerializer,
    KioskIdentifyInputSerializer, KioskIdentifyResponseSerializer,
    KioskClockInputSerializer, KioskClockOutInputSerializer, KioskClockResponseSerializer,
    KioskErrorSerializer,
)
from apps.tasks.models import TaskAssignment
from apps.tasks.serializers import TaskAssignmentSerializer
from .authentication import DeviceTokenAuthentication
from .throttling import KioskIdentifyThrottle, KioskPairThrottle, KioskClockThrottle
from .utils import find_employee_by_pin


class KioskPairView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [KioskPairThrottle]

    @extend_schema(
        request=KioskPairInputSerializer,
        responses={201: KioskPairResponseSerializer, 400: KioskErrorSerializer, 404: KioskErrorSerializer},
    )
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
        KioskDevice.objects.create(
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

    @extend_schema(
        request=KioskIdentifyInputSerializer,
        responses={200: KioskIdentifyResponseSerializer, 401: KioskErrorSerializer},
    )
    def post(self, request):
        serializer = KioskIdentifyInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        company = request.user.company
        pin = serializer.validated_data['pin']
        employee = find_employee_by_pin(company, pin)
        if not employee:
            return Response({'error': 'Ungültige PIN'}, status=status.HTTP_401_UNAUTHORIZED)

        open_entry = TimeEntry.objects.filter(
            employee=employee,
            clock_out__isnull=True, is_void=False,
        ).first()

        state = 'clocked_in' if open_entry else 'clocked_out'

        return Response(KioskIdentifyResponseSerializer({
            'employee_id': employee.id,
            'display_name': str(employee),
            'state': state,
            'open_entry_id': open_entry.id if open_entry else None,
            'clocked_in_at': open_entry.clock_in if open_entry else None,
        }).data)


def _clock_employee(request, serializer_class=KioskClockInputSerializer):
    serializer = serializer_class(data=request.data)
    serializer.is_valid(raise_exception=True)
    company = request.user.company
    pin = serializer.validated_data['pin']
    employee_id = serializer.validated_data['employee_id']
    employee = find_employee_by_pin(company, pin)
    if not employee or employee.id != employee_id:
        return None, serializer, Response({'error': 'Ungültige PIN'}, status=status.HTTP_401_UNAUTHORIZED)
    return employee, serializer, None


class KioskClockInView(APIView):
    authentication_classes = [DeviceTokenAuthentication]
    permission_classes = [IsAuthenticated]
    throttle_classes = [KioskClockThrottle]

    @extend_schema(
        request=KioskClockInputSerializer,
        responses={201: KioskClockResponseSerializer, 400: KioskErrorSerializer, 401: KioskErrorSerializer},
    )
    def post(self, request):
        employee, _serializer, error = _clock_employee(request)
        if error:
            return error

        if not employee.pin_hash:
            return Response({'error': 'Mitarbeiter hat keine PIN'}, status=status.HTTP_400_BAD_REQUEST)

        open_entry = TimeEntry.objects.filter(
            employee=employee,
            clock_out__isnull=True, is_void=False,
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
                'device_id': request.user.device.id,
            },
        )

        return Response(KioskClockResponseSerializer(entry).data, status=status.HTTP_201_CREATED)


class KioskClockOutView(APIView):
    authentication_classes = [DeviceTokenAuthentication]
    permission_classes = [IsAuthenticated]
    throttle_classes = [KioskClockThrottle]

    @extend_schema(
        request=KioskClockOutInputSerializer,
        responses={200: KioskClockResponseSerializer, 400: KioskErrorSerializer, 401: KioskErrorSerializer},
    )
    def post(self, request):
        employee, serializer, error = _clock_employee(request, KioskClockOutInputSerializer)
        if error:
            return error

        try:
            entry = TimeEntry.objects.get(
                employee=employee,
                clock_out__isnull=True, is_void=False,
            )
        except TimeEntry.DoesNotExist:
            return Response({'error': 'Keine offene Buchung zum Ausstempeln'}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        break_minutes = serializer.validated_data['break_minutes']
        if break_minutes and break_minutes * 60 >= (now - entry.clock_in).total_seconds():
            return Response({'error': 'Die Pause ist länger als die Arbeitszeit'}, status=status.HTTP_400_BAD_REQUEST)

        entry.clock_out = now
        entry.break_minutes = break_minutes
        entry.save(update_fields=['clock_out', 'break_minutes', 'updated_at'])

        AuditLog.objects.create(
            time_entry=entry,
            changed_by=None,
            action='UPDATE',
            payload={
                'clock_out': str(now),
                'break_minutes': break_minutes,
                'source': 'kiosk',
                'device_id': request.user.device.id,
            },
        )

        return Response(KioskClockResponseSerializer(entry).data)


class KioskTodosView(APIView):
    authentication_classes = [DeviceTokenAuthentication]
    permission_classes = [IsAuthenticated]

    @extend_schema(
        parameters=[OpenApiParameter('employee_id', int, OpenApiParameter.QUERY, required=True)],
        responses={200: TaskAssignmentSerializer(many=True), 400: KioskErrorSerializer, 404: KioskErrorSerializer},
    )
    def get(self, request):
        employee_id = request.query_params.get('employee_id')
        if not employee_id:
            return Response({'error': 'employee_id erforderlich'}, status=status.HTTP_400_BAD_REQUEST)

        company = request.user.company
        try:
            employee = CompanyEmployeeProfile.objects.get(id=employee_id, company=company)
        except CompanyEmployeeProfile.DoesNotExist:
            return Response({'error': 'Mitarbeiter nicht gefunden'}, status=status.HTTP_404_NOT_FOUND)

        assignments = TaskAssignment.objects.filter(
            employee=employee,
            is_completed=False,
        ).prefetch_related('items').select_related('template')

        return Response(TaskAssignmentSerializer(assignments, many=True).data)
