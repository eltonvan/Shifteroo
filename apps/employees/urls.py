from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CompanyViewSet, LocationViewSet, EmployeeProfileViewSet, ShiftViewSet, TimeEntryViewSet, AuditLogViewSet, ComplianceCheckView

# Create routers and register our viewsets
router = DefaultRouter()
router.register(r'companies', CompanyViewSet)
router.register(r'locations', LocationViewSet)
router.register(r'employees', EmployeeProfileViewSet)
router.register(r'shifts', ShiftViewSet)
router.register(r'timeentries', TimeEntryViewSet)
router.register(r'auditlogs', AuditLogViewSet)

# Custom compliance endpoints
compliance_urls = [
    path('compliance/', ComplianceCheckView.as_view({'get': 'list'}), name='compliance-check'),
    path('compliance/clock-in/', ComplianceCheckView.as_view({'post': 'clock_in'}), name='clock-in'),
    path('compliance/clock-out/', ComplianceCheckView.as_view({'post': 'clock_out'}), name='clock-out'),
    path('compliance/shifts/', ComplianceCheckView.as_view({'get': 'shift_list'}), name='shift-list'),
]

urlpatterns = [
    path('', include(router.urls)),
    path('', include(compliance_urls)),
]