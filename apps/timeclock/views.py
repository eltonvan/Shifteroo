from rest_framework import viewsets, status, generics
from rest_framework.response import Response
from django.contrib.auth.models import User
from .models import Company, Location, EmployeeProfile, Shift, TimeEntry, AuditLog
from .serializers import CompanySerializer, LocationSerializer, EmployeeProfileSerializer, ShiftSerializer, TimeEntrySerializer, AuditLogSerializer
from .engine import generate_compliance_report, validate_shift_compliance, is_valid_clock_out
from django.utils import timezone
from datetime import datetime

class CompanyViewSet(viewsets.ModelViewSet):
    queryset = Company.objects.all()
    serializer_class = CompanySerializer

class LocationViewSet(viewsets.ModelViewSet):
    queryset = Location.objects.all()
    serializer_class = LocationSerializer

class EmployeeProfileViewSet(viewsets.ModelViewSet):
    queryset = EmployeeProfile.objects.all()
    serializer_class = EmployeeProfileSerializer

class ShiftViewSet(viewsets.ModelViewSet):
    queryset = Shift.objects.all()
    serializer_class = ShiftSerializer
    
    def create(self, request, *args, **kwargs):
        # Validate shift compliance before creating
        shift_start = request.data.get('start_time')
        shift_end = request.data.get('end_time')
        break_minutes = request.data.get('break_minutes')
        
        if shift_start and shift_end:
            try:
                shift_start_dt = timezone.datetime.fromisoformat(shift_start.replace('Z', '+00:00'))
                shift_end_dt = timezone.datetime.fromisoformat(shift_end.replace('Z', '+00:00'))
                
                # Get previous shift for rest period validation (simplified)
                previous_shift = Shift.objects.filter(
                    employee=request.data.get('employee')
                ).order_by('-end_time').first()
                
                previous_shift_end = previous_shift.end_time if previous_shift else None
                
                compliance_result = validate_shift_compliance(shift_start_dt, shift_end_dt, break_minutes, previous_shift_end)
                
                if compliance_result['status'] == 'non-compliant':
                    return Response(
                        {'error': compliance_result['error']},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            except Exception as e:
                return Response(
                    {'error': str(e)},
                    status=status.HTTP_400_BAD_REQUEST
                )
        
        return super().create(request, *args, **kwargs)

class TimeEntryViewSet(viewsets.ModelViewSet):
    queryset = TimeEntry.objects.all()
    serializer_class = TimeEntrySerializer

class AuditLogViewSet(viewsets.ModelViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer

class ComplianceCheckView(generics.GenericAPIView):
    def list(self, request, *args, **kwargs):
        # Return compliance status for all entries
        time_entries = TimeEntry.objects.all()
        employee_profile = None  # Simplified for now
        
        if time_entries:
            report = generate_compliance_report(time_entries, employee_profile)
            return Response(report)
        else:
            return Response({'status': 'No time entries found'})

    def clock_in(self, request, *args, **kwargs):
        # This would typically involve more complex logic
        employee_id = request.data.get('employee_id')
        clock_in = request.data.get('clock_in')
        
        if not employee_id or not clock_in:
            return Response(
                {'error': 'Employee ID and clock-in time required'},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        # Create the time entry
        try:
            user = User.objects.get(id=employee_id)
            employee_profile = EmployeeProfile.objects.get(user=user)
            
            time_entry = TimeEntry.objects.create(
                employee=employee_profile,
                clock_in=timezone.now()
            )
            
            return Response({'status': 'Clocked in successfully', 'entry_id': time_entry.id})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
    
    def clock_out(self, request, *args, **kwargs):
        entry_id = request.data.get('entry_id')
        clock_out = request.data.get('clock_out')
        
        if not entry_id:
            return Response(
                {'error': 'Time entry ID required'},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        try:
            time_entry = TimeEntry.objects.get(id=entry_id)
            
            # Validate clock out time if provided
            if clock_out:
                clock_out_dt = timezone.datetime.fromisoformat(clock_out.replace('Z', '+00:00'))
                is_valid_clock_out(time_entry.clock_in, clock_out_dt, time_entry.employee)
                time_entry.clock_out = clock_out_dt
            
            time_entry.save()
            
            return Response({'status': 'Clocked out successfully'})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
    
    def get_shifts(self, request, *args, **kwargs):
        employee_id = request.query_params.get('employee_id')
        
        if not employee_id:
            return Response(
                {'error': 'Employee ID required'},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        try:
            shifts = Shift.objects.filter(employee__id=employee_id).order_by('-start_time')
            serializer = ShiftSerializer(shifts, many=True)
            return Response(serializer.data)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
