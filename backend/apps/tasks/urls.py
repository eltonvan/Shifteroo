from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import TaskViewSet, TimesheetEntryViewSet, TimeCardViewSet

# Create routers and register our viewsets
router = DefaultRouter()
router.register(r'tasks', TaskViewSet)
router.register(r'timesheet-entries', TimesheetEntryViewSet)
router.register(r'time-cards', TimeCardViewSet)

urlpatterns = [
    path('', include(router.urls)),
]