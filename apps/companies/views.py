from rest_framework import viewsets, status
from rest_framework.response import Response
from .models import Company, Location, EmployeeProfile, Shift, TimeEntry, AuditLog
from .serializers import CompanySerializer, LocationSerializer, EmployeeProfileSerializer, ShiftSerializer, TimeEntrySerializer, AuditLogSerializer

# ViewSets for companies app
class CompanyViewSet(viewsets.ModelViewSet):
    queryset = Company.objects.all()
    serializer_class = CompanySerializer

class LocationViewSet(viewsets.ModelViewSet):
    queryset = Location.objects.all()
    serializer_class = LocationSerializer

# ViewSets for employees app
class EmployeeProfileViewSet(viewsets.ModelViewSet):
    queryset = EmployeeProfile.objects.all()
    serializer_class = EmployeeProfileSerializer

# ViewSets for timeclock app
class ShiftViewSet(viewsets.ModelViewSet):
    queryset = Shift.objects.all()
    serializer_class = ShiftSerializer

class TimeEntryViewSet(viewsets.ModelViewSet):
    queryset = TimeEntry.objects.all()
    serializer_class = TimeEntrySerializer

class AuditLogViewSet(viewsets.ModelViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer