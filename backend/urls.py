from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/companies/', include('apps.companies.urls')),
    path('api/employees/', include('apps.employees.urls')),
    path('api/timeclock/', include('apps.timeclock.urls')),
    path('api/compliance/', include('apps.compliance.urls')),
    path('api/tasks/', include('apps.tasks.urls')),
]