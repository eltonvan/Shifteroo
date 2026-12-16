import ipaddress

from django.conf import settings
from django.http import HttpResponsePermanentRedirect


class ClientIPMiddleware:
    """Behind a proxy every request arrives from the proxy's address.

    Restores the visitor's address from a header the proxy sets, for the shop
    network check and the rate limits. Only set CLIENT_IP_HEADER when the app
    cannot be reached except through that proxy, or the header can be forged.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if settings.CLIENT_IP_HEADER:
            try:
                address = ipaddress.ip_address(request.META.get(settings.CLIENT_IP_HEADER, '').strip())
            except ValueError:
                pass
            else:
                request.META['REMOTE_ADDR'] = str(address)
        return self.get_response(request)


class CanonicalHostMiddleware:
    """Sends www.<domain> to <domain>, so every browser and tablet uses one address.

    Logins and tablet pairings are stored per address; two addresses would mean two of each.
    Off unless CANONICAL_HOST is set.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        canonical = settings.CANONICAL_HOST
        if canonical and request.get_host().split(':')[0].lower() == f'www.{canonical}':
            scheme = 'https' if request.is_secure() else 'http'
            return HttpResponsePermanentRedirect(f'{scheme}://{canonical}{request.get_full_path()}')
        return self.get_response(request)
