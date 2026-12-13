from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    CompanyViewSet, LocationViewSet, CompanyEmployeeProfileViewSet,
    ShiftViewSet, TimeEntryViewSet, AuditLogViewSet,
    DevicePairingCodeViewSet, KioskDeviceViewSet, TimeEntryCorrectionViewSet,
    onboard_company,
)
from .kiosk_views import (
    KioskPairView, KioskIdentifyView, KioskClockInView, KioskClockOutView,
    KioskTodosView,
)
from .clock_views import (
    KioskPunchViewSet, KioskRosterView, KioskSyncView, my_overview, tap, tap_tag,
)
from .reporting_views import compliance_violations, minijob_status, timesheet_export

router = DefaultRouter()
router.register(r'companies', CompanyViewSet, basename='company')
router.register(r'locations', LocationViewSet, basename='location')
router.register(r'employees', CompanyEmployeeProfileViewSet, basename='companyemployeeprofile')
router.register(r'shifts', ShiftViewSet, basename='shift')
router.register(r'timeentries', TimeEntryViewSet, basename='timeentry')
router.register(r'time-corrections', TimeEntryCorrectionViewSet, basename='timeentrycorrection')
router.register(r'auditlogs', AuditLogViewSet, basename='auditlog')
router.register(r'pairing-codes', DevicePairingCodeViewSet, basename='devicepairingcode')
router.register(r'kiosk-devices', KioskDeviceViewSet, basename='kioskdevice')
router.register(r'kiosk-punches', KioskPunchViewSet, basename='kioskpunch')

urlpatterns = [
    path('', include(router.urls)),
    path('onboarding/company/', onboard_company, name='onboard-company'),
    path('kiosk/pair/', KioskPairView.as_view(), name='kiosk-pair'),
    path('kiosk/identify/', KioskIdentifyView.as_view(), name='kiosk-identify'),
    path('kiosk/clock-in/', KioskClockInView.as_view(), name='kiosk-clock-in'),
    path('kiosk/clock-out/', KioskClockOutView.as_view(), name='kiosk-clock-out'),
    path('kiosk/roster/', KioskRosterView.as_view(), name='kiosk-roster'),
    path('kiosk/sync/', KioskSyncView.as_view(), name='kiosk-sync'),
    path('tap/', tap, name='tap'),
    path('locations/<int:location_id>/tap-tag/', tap_tag, name='tap-tag'),
    path('me/overview/', my_overview, name='my-overview'),
    path('kiosk/tasks/', KioskTodosView.as_view(), name='kiosk-tasks'),
    path('reports/compliance-violations/', compliance_violations, name='compliance-violations'),
    path('reports/minijob-status/', minijob_status, name='minijob-status'),
    path('reports/timesheet-export/', timesheet_export, name='timesheet-export'),
]
