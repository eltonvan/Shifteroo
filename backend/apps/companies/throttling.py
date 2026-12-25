from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle

from .network import visitor


class VisitorIdent:
    """Counts all addresses of one IPv6 connection as one visitor."""

    def get_ident(self, request):
        return visitor(super().get_ident(request))


class VisitorThrottle(VisitorIdent, AnonRateThrottle):
    pass


class KioskIdentifyThrottle(VisitorIdent, SimpleRateThrottle):
    scope = 'kiosk_identify'

    def get_cache_key(self, request, view):
        device_token = request.META.get('HTTP_X_DEVICE_TOKEN')
        if device_token:
            return f'kiosk_identify:{device_token}'
        return self.get_ident(request)


class KioskPairThrottle(VisitorIdent, SimpleRateThrottle):
    scope = 'kiosk_pair'

    def get_cache_key(self, request, view):
        return f'kiosk_pair:{self.get_ident(request)}'
