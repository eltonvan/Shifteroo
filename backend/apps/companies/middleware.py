import ipaddress

from django.conf import settings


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
