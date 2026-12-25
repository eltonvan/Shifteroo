from django.conf import settings
from django.contrib import admin
from django.urls import path, include, re_path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView, SpectacularRedocView

from .frontend import spa

urlpatterns = [
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
    
    path('api/', include('apps.companies.urls')),
    path('api/', include('apps.authentication.urls')),
    path('api/', include('apps.tasks.urls')),
    path('api/', include('apps.subscriptions.urls')),

    re_path(r'^(?!(?:api|admin|static)(?:/|$)).*$', spa),
]

if settings.ADMIN_PATH:
    urlpatterns.insert(0, path(f'{settings.ADMIN_PATH}/', admin.site.urls))
