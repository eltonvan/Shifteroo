from datetime import timedelta

from django.utils import timezone
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework.authentication import TokenAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import AuthToken, hash_key

# A phone that has not been opened for this long has to sign in again.
IDLE_LIMIT = timedelta(days=60)
# Recording every request would write on every read.
TOUCH_EVERY = timedelta(hours=1)


class ExpiringTokenAuthentication(TokenAuthentication):
    model = AuthToken

    def authenticate_credentials(self, key):
        user, token = super().authenticate_credentials(hash_key(key))
        now = timezone.now()
        if now - token.last_used_at > IDLE_LIMIT:
            token.delete()
            raise AuthenticationFailed('Sitzung abgelaufen. Bitte neu anmelden.')
        if now - token.last_used_at > TOUCH_EVERY:
            AuthToken.objects.filter(pk=token.pk).update(last_used_at=now)
        return user, token


class ExpiringTokenScheme(OpenApiAuthenticationExtension):
    target_class = 'apps.authentication.authentication.ExpiringTokenAuthentication'
    name = 'tokenAuth'

    def get_security_definition(self, auto_schema):
        return {'type': 'apiKey', 'in': 'header', 'name': 'Authorization',
                'description': 'Token-based authentication with the prefix "Token ".'}
