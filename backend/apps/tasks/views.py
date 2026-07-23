from rest_framework import viewsets, status
from rest_framework.response import Response
from .models import Task, TimesheetEntry, TimeCard
from .serializers import TaskSerializer, TimesheetEntrySerializer, TimeCardSerializer

class TaskViewSet(viewsets.ModelViewSet):
    queryset = Task.objects.all()
    serializer_class = TaskSerializer
    
    def get_queryset(self):
        # Filter tasks by the current user or all tasks for admin
        user = self.request.user
        if user.is_staff:
            return Task.objects.all()
        else:
            return Task.objects.filter(assigned_to__user=user)
    
    def perform_create(self, serializer):
        # Set created_by to the current user
        serializer.save(created_by=self.request.user)

class TimesheetEntryViewSet(viewsets.ModelViewSet):
    queryset = TimesheetEntry.objects.all()
    serializer_class = TimesheetEntrySerializer
    
    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return TimesheetEntry.objects.all()
        else:
            return TimesheetEntry.objects.filter(employee__user=user)

class TimeCardViewSet(viewsets.ModelViewSet):
    queryset = TimeCard.objects.all()
    serializer_class = TimeCardSerializer
    
    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return TimeCard.objects.all()
        else:
            return TimeCard.objects.filter(employee__user=user)