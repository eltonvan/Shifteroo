from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CompanyViewSet, LocationViewSet, CompanyEmployeeProfileViewSet, ShiftViewSet, TimeEntryViewSet, AuditLogViewSet

# Create routers and register our viewsets
router = DefaultRouter()
router.register(r'companies', CompanyViewSet)
router.register(r'locations', LocationViewSet)
router.register(r'employees', CompanyEmployeeProfileViewSet)
router.register(r'shifts', ShiftViewSet)
router.register(r'timeentries', TimeEntryViewSet)
router.register(r'auditlogs', AuditLogViewSet)

urlpatterns = [
    path('', include(router.urls)),
]