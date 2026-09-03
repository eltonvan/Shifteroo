from rest_framework.throttling import SimpleRateThrottle


class KioskIdentifyThrottle(SimpleRateThrottle):
    scope = 'kiosk_identify'

    def get_cache_key(self, request, view):
        device_token = request.META.get('HTTP_X_DEVICE_TOKEN')
        if device_token:
            return f'kiosk_identify:{device_token}'
        return self.get_ident(request)


class KioskPairThrottle(SimpleRateThrottle):
    scope = 'kiosk_pair'

    def get_cache_key(self, request, view):
        return self.get_ident(request)

