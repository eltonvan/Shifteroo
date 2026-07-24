from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    TaskViewSet, TaskTemplateViewSet, TaskTemplateItemViewSet,
    TaskAssignmentViewSet, TaskAssignmentItemViewSet,
    TimesheetEntryViewSet, TimeCardViewSet,
)

router = DefaultRouter()
router.register(r'tasks', TaskViewSet, basename='task')
router.register(r'task-templates', TaskTemplateViewSet, basename='tasktemplate')
router.register(r'task-template-items', TaskTemplateItemViewSet, basename='tasktemplateitem')
router.register(r'task-assignments', TaskAssignmentViewSet, basename='taskassignment')
router.register(r'task-assignment-items', TaskAssignmentItemViewSet, basename='taskassignmentitem')
router.register(r'timesheet-entries', TimesheetEntryViewSet, basename='timesheetentry')
router.register(r'time-cards', TimeCardViewSet, basename='timecard')

urlpatterns = [
    path('', include(router.urls)),
]
