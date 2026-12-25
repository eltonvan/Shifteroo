from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle

from .network import visitor


class VisitorIdent:
    """Counts all addresses of one IPv6 connection as one visitor."""

    def get_ident(self, request):
        return visitor(super().get_ident(request))


class VisitorThrottle(VisitorIdent, AnonRateThrottle):
    pass


class KioskIdentifyThrottle(SimpleRateThrottle):
    scope = 'kiosk_identify'

    def get_cache_key(self, request, view):
        return f'kiosk_identify:{request.user.pk}'  # the tablet, already authenticated


class KioskPairThrottle(VisitorIdent, SimpleRateThrottle):
    scope = 'kiosk_pair'

    def get_cache_key(self, request, view):
        return f'kiosk_pair:{self.get_ident(request)}'
