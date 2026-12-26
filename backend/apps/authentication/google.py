"""Google sign-in: the browser is sent to Google and comes back with a one-time code.

No Google script runs on our pages, so Google learns nothing about visitors who do not use it.
Off until both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.
"""
import logging

import requests
from django.conf import settings
from google.auth import jwt

logger = logging.getLogger(__name__)

TOKEN_URL = 'https://oauth2.googleapis.com/token'
ISSUERS = ('https://accounts.google.com', 'accounts.google.com')


class GoogleError(Exception):
    """The message is shown to the visitor."""


def google_enabled():
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def redirect_uri():
    """Must be entered in the Google console exactly like this."""
    return f'{settings.PUBLIC_URL}/google-callback'


def claims_for_code(code, verifier):
    """Who signed in at Google. `verifier` proves that the same browser started the sign-in (PKCE)."""
    try:
        response = requests.post(TOKEN_URL, timeout=8, data={
            'grant_type': 'authorization_code',
            'code': code,
            'code_verifier': verifier,
            'client_id': settings.GOOGLE_CLIENT_ID,
            'client_secret': settings.GOOGLE_CLIENT_SECRET,
            'redirect_uri': redirect_uri(),
        })
        data = response.json()
    except (requests.RequestException, ValueError):
        raise GoogleError('Google ist gerade nicht erreichbar. Bitte noch einmal versuchen.')
    if response.status_code != 200:
        # e.g. invalid_grant (code used or expired), invalid_client (wrong secret)
        logger.warning('Google refused a sign-in code: %s', data.get('error'))
        raise GoogleError('Die Google-Anmeldung ist abgelaufen. Bitte noch einmal versuchen.')
    try:
        # Received from Google itself over TLS, so its signature needs no second check (OpenID Connect
        # Core 3.1.3.7). Never pass a token here that came from a browser.
        claims = jwt.decode(data['id_token'], verify=False)
    except (KeyError, ValueError):
        raise GoogleError('Google-Anmeldung fehlgeschlagen.')
    if claims.get('aud') != settings.GOOGLE_CLIENT_ID or claims.get('iss') not in ISSUERS or not claims.get('sub'):
        raise GoogleError('Google-Anmeldung fehlgeschlagen.')
    if not claims.get('email') or claims.get('email_verified') is not True:
        raise GoogleError('Keine bestätigte E-Mail im Google-Konto gefunden.')
    return claims
