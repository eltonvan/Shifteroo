from rest_framework import status
from rest_framework.exceptions import Throttled
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from django.db import transaction
from django.utils import timezone
from .models import TimeEntry, KioskDevice, DevicePairingCode
from drf_spectacular.utils import extend_schema
from .serializers import (
    KioskPairInputSerializer, KioskPairResponseSerializer,
    KioskIdentifyInputSerializer, KioskIdentifyResponseSerializer,
    KioskErrorSerializer,
)
from .authentication import DeviceTokenAuthentication
from .counters import counters
from .throttling import KioskIdentifyThrottle, KioskPairThrottle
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

        with transaction.atomic():
            # Locked, so that two tablets cannot both use one code.
            code = DevicePairingCode.objects.select_for_update().select_related(
                'company', 'location').filter(code=code_str).first()
            if not code:
                return Response({'error': 'Ungültiger Kopplungscode'}, status=status.HTTP_404_NOT_FOUND)
            if not code.is_valid:
                return Response({'error': 'Kopplungscode abgelaufen oder bereits verwendet'}, status=status.HTTP_400_BAD_REQUEST)
            device = KioskDevice.objects.create(
                company=code.company,
                location=code.location,
                name=f'Gerät ({code.location.name})',
            )
            code.used_at = timezone.now()
            code.save(update_fields=['used_at'])

        return Response(KioskPairResponseSerializer({
            'device_token': device.raw_token,
            'company_name': code.company.name,
            'location_name': code.location.name,
            'company_id': code.company.id,
            'location_id': code.location.id,
        }).data, status=status.HTTP_201_CREATED)


# Per tablet. Only wrong PINs count: at a shift change a dozen people sign in within a minute.
WRONG_PIN_LIMIT = 10
WRONG_PIN_SECONDS = 300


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

        key = f'wrong_pins:{request.user.device.pk}'
        wrong = counters.get(key, 0)
        if wrong >= WRONG_PIN_LIMIT:
            raise Throttled(detail='Zu viele falsche PINs. Bitte in fünf Minuten erneut versuchen.')

        company = request.user.company
        pin = serializer.validated_data['pin']
        employee = find_employee_by_pin(company, pin, request.user.location)
        if not employee:
            counters.set(key, wrong + 1, WRONG_PIN_SECONDS)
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
