import binascii
import hashlib
import os

from django.conf import settings
from django.db import models


def new_key() -> str:
    return binascii.hexlify(os.urandom(20)).decode()


def hash_key(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


class AuthToken(models.Model):
    """One sign-in on one device.

    Unlike DRF's own token (one per user), signing out or being signed out of
    one device leaves the others alone, and an unused token expires.

    Only a SHA-256 of the secret is stored, so a database dump or backup does not
    contain working sessions. The secret exists in `raw_key` right after creation
    (that is what the client receives) and nowhere else.
    """
    key = models.CharField(max_length=64, primary_key=True, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='auth_tokens')
    created = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(auto_now_add=True, db_index=True)

    def save(self, *args, **kwargs):
        if self._state.adding and not self.key:
            self.raw_key = new_key()
            self.key = hash_key(self.raw_key)
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.user_id}:{self.key[:6]}'


class GoogleIdentity(models.Model):
    """The Google account somebody signs in with. Google's `sub` never changes; an address can."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='google_identity')
    sub = models.CharField(max_length=255, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'{self.user_id}: Google'


class TermsAcceptance(models.Model):
    """Which version of the AGB and AVV somebody agreed to when signing up, and when."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='terms_acceptances')
    version = models.CharField(max_length=40)
    accepted_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'{self.user_id}: {self.version}'
