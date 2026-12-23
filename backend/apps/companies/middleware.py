import ipaddress

from django.conf import settings
from django.http import HttpResponsePermanentRedirect


def _trusted(address):
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return False
    return any(ip in network for network in settings.TRUSTED_PROXY_NETWORKS)


class ClientIPMiddleware:
    """Behind a proxy every request arrives from the proxy's address.

    Restores the visitor's address from a header the proxy sets, for the shop
    network check and the rate limits. The header is only believed when the request
    really comes from the proxy (TRUSTED_PROXY_CIDRS): other containers on the same
    Docker network could otherwise send any address they like.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if settings.CLIENT_IP_HEADER and (
            not settings.TRUSTED_PROXY_NETWORKS or _trusted(request.META.get('REMOTE_ADDR', ''))
        ):
            try:
                address = ipaddress.ip_address(request.META.get(settings.CLIENT_IP_HEADER, '').strip())
            except ValueError:
                pass
            else:
                request.META['REMOTE_ADDR'] = str(address)
        return self.get_response(request)


class ContentSecurityPolicyMiddleware:
    """Limits what a page may load, so an injected script could neither load code from
    elsewhere nor send the login token away. Not applied to the admin and API docs."""

    def __init__(self, get_response):
        self.get_response = get_response
        self.unrestricted = ('/api/docs', '/api/redoc', '/api/schema')
        if settings.ADMIN_PATH:
            self.unrestricted += (f'/{settings.ADMIN_PATH}/',)

    def __call__(self, request):
        response = self.get_response(request)
        if settings.CONTENT_SECURITY_POLICY and not request.path.startswith(self.unrestricted):
            response.headers.setdefault('Content-Security-Policy', settings.CONTENT_SECURITY_POLICY)
        return response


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
