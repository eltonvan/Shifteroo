from datetime import timedelta
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from apps.authentication.models import hash_key
from .models import KioskDevice


class KioskDeviceUser:
    is_authenticated = True
    is_anonymous = False

    def __init__(self, device):
        self.device = device
        self.company = device.company
        self.location = device.location
        self.pk = device.id
        self.id = device.id


class DeviceTokenAuthentication(BaseAuthentication):
    def authenticate(self, request):
        token = request.META.get('HTTP_X_DEVICE_TOKEN')
        if not token:
            raise AuthenticationFailed('X-Device-Token Header fehlt')

        try:
            device = KioskDevice.objects.select_related('company', 'location').get(
                token_hash=hash_key(token), is_active=True)
        except KioskDevice.DoesNotExist:
            raise AuthenticationFailed('Ungültiger oder deaktivierter Gerätetoken')

        now = timezone.now()
        last = device.last_seen_at
        address = request.META.get('REMOTE_ADDR') or None
        if last is None or now - last > timedelta(seconds=60) or device.last_ip != address:
            KioskDevice.objects.filter(pk=device.pk).update(last_seen_at=now, last_ip=address)

        return (KioskDeviceUser(device), device)


class DeviceTokenAuthenticationScheme(OpenApiAuthenticationExtension):
    target_class = 'apps.companies.authentication.DeviceTokenAuthentication'
    name = 'DeviceToken'

    def get_security_definition(self, auto_schema):
        return {
            'type': 'apiKey',
            'in': 'header',
            'name': 'X-Device-Token',
        }

