from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from .models import Company, Location, CompanyEmployeeProfile, Shift, TimeEntry, AuditLog, KioskDevice, DevicePairingCode
from .serializers import (
    CompanySerializer, LocationSerializer, CompanyEmployeeProfileSerializer,
    ShiftSerializer, TimeEntrySerializer, AuditLogSerializer,
    DevicePairingCodeSerializer, KioskDeviceSerializer,
)
from .permissions import IsCompanyMember
from .utils import get_user_company
from datetime import timedelta
from django.utils import timezone
import secrets
import string


class CompanyViewSet(viewsets.ModelViewSet):
    serializer_class = CompanySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if getattr(user, 'is_staff', False):
            return Company.objects.all()
        company = get_user_company(self.request)
        if company:
            return Company.objects.filter(pk=company.pk)
        return Company.objects.none()

    def perform_create(self, serializer):
        if not getattr(self.request.user, 'is_staff', False):
            raise PermissionDenied('Nur Administratoren können Unternehmen anlegen')
        serializer.save()


class LocationViewSet(viewsets.ModelViewSet):
    serializer_class = LocationSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        company = get_user_company(self.request)
        if company:
            return Location.objects.filter(company=company).select_related('company')
        if getattr(self.request.user, 'is_staff', False):
            return Location.objects.all().select_related('company')
        return Location.objects.none()


class CompanyEmployeeProfileViewSet(viewsets.ModelViewSet):
    serializer_class = CompanyEmployeeProfileSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        company = get_user_company(self.request)
        if company:
            return CompanyEmployeeProfile.objects.filter(
                company=company
            ).select_related('user', 'location', 'company')
        if getattr(self.request.user, 'is_staff', False):
            return CompanyEmployeeProfile.objects.all().select_related('user', 'location', 'company')
        return CompanyEmployeeProfile.objects.none()


class ShiftViewSet(viewsets.ModelViewSet):
    serializer_class = ShiftSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['status', 'employee', 'location', 'start_time', 'end_time']
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['start_time', 'end_time', 'status']

    def get_queryset(self):
        if getattr(self.request.user, 'is_staff', False):
            return Shift.objects.all().select_related('employee__user', 'location')
        company = get_user_company(self.request)
        if company:
            return Shift.objects.filter(
                employee__company=company
            ).select_related('employee__user', 'location')
        return Shift.objects.none()


class TimeEntryViewSet(viewsets.ModelViewSet):
    serializer_class = TimeEntrySerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]
    filterset_fields = ['status', 'employee', 'clock_in', 'clock_out']
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['clock_in', 'clock_out', 'status']

    def get_queryset(self):
        if getattr(self.request.user, 'is_staff', False):
            return TimeEntry.objects.all().select_related('employee__user', 'shift', 'approved_by')
        company = get_user_company(self.request)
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
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        if getattr(self.request.user, 'is_staff', False):
            return AuditLog.objects.all().select_related('time_entry', 'changed_by').order_by('-timestamp')
        company = get_user_company(self.request)
        if company:
            return AuditLog.objects.filter(
                time_entry__employee__company=company
            ).select_related('time_entry', 'changed_by').order_by('-timestamp')
        return AuditLog.objects.none()


def generate_pairing_code():
    alphabet = string.ascii_uppercase + string.digits
    return ''.join(secrets.choice(alphabet) for _ in range(6))


class DevicePairingCodeViewSet(viewsets.ModelViewSet):
    serializer_class = DevicePairingCodeSerializer
    permission_classes = [IsAuthenticated, IsCompanyMember]

    def get_queryset(self):
        if getattr(self.request.user, 'is_staff', False):
            return DevicePairingCode.objects.all().select_related('location', 'created_by')
        company = get_user_company(self.request)
        if company:
            return DevicePairingCode.objects.filter(company=company).select_related('location', 'created_by')
        return DevicePairingCode.objects.none()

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

    def get_queryset(self):
        if getattr(self.request.user, 'is_staff', False):
            return KioskDevice.objects.all().select_related('location')
        company = get_user_company(self.request)
        if company:
            return KioskDevice.objects.filter(company=company).select_related('location')
        return KioskDevice.objects.none()
