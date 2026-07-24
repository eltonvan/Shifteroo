from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('apps.companies.urls')),
    path('api/', include('apps.authentication.urls')),
    path('api/', include('apps.tasks.urls')),
    path('api/compliance/', include('apps.compliance.urls')),
]
