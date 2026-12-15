import binascii
import os

from django.conf import settings
from django.db import models


def new_key() -> str:
    return binascii.hexlify(os.urandom(20)).decode()


class AuthToken(models.Model):
    """One sign-in on one device.

    Unlike DRF's own token (one per user), signing out or being signed out of
    one device leaves the others alone, and an unused token expires.
    """
    key = models.CharField(max_length=40, primary_key=True, default=new_key, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='auth_tokens')
    created = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(auto_now_add=True, db_index=True)

    def __str__(self):
        return f'{self.user_id}:{self.key[:6]}'
