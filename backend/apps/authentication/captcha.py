"""Cloudflare Turnstile. Inactive until both keys are configured."""
import requests
from django.conf import settings

VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'


def captcha_enabled():
    return bool(settings.TURNSTILE_SITE_KEY and settings.TURNSTILE_SECRET_KEY)


def captcha_passed(token, address):
    if not captcha_enabled():
        return True
    if not token:
        return False
    try:
        response = requests.post(VERIFY_URL, timeout=5, data={
            'secret': settings.TURNSTILE_SECRET_KEY, 'response': token, 'remoteip': address,
        })
        return response.json().get('success') is True
    except (requests.RequestException, ValueError):
        return False
