from django.conf import settings
from django.contrib import admin
from django.urls import path, include, re_path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView, SpectacularRedocView

from .frontend import health, spa

urlpatterns = [
    path('api/health/', health),
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
    
    path('api/', include('apps.companies.urls')),
    path('api/', include('apps.authentication.urls')),
    path('api/', include('apps.tasks.urls')),
    path('api/', include('apps.subscriptions.urls')),

    # Not for files: a page still open after an update asks for files of the old version, and must
    # learn that they are gone instead of getting HTML.
    re_path(r'^(?!(?:api|admin|static|assets)(?:/|$)).*$', spa),
]

if settings.ADMIN_PATH:
    urlpatterns.insert(0, path(f'{settings.ADMIN_PATH}/', admin.site.urls))
