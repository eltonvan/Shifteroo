"""Forgot-password by email.

The link carries Django's own signed token: it contains the password hash, so it
stops working as soon as the password changes (single use), and it expires after
PASSWORD_RESET_TIMEOUT seconds.
"""
import logging
import threading

from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import EmailMessage
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from apps.companies.counters import counters

logger = logging.getLogger(__name__)

# Mails per address and hour. More are silently skipped, so nobody can be flooded.
MAILS_PER_ADDRESS = 3

GENERIC_ANSWER = 'Wenn zu dieser E-Mail-Adresse ein Konto existiert, haben wir einen Link zum Zurücksetzen gesendet.'
INVALID_LINK = 'Der Link ist ungültig oder abgelaufen. Bitte fordern Sie einen neuen an.'


def reset_link(user) -> str:
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    return f'{settings.PUBLIC_URL}/reset-password?uid={uid}&token={default_token_generator.make_token(user)}'


def user_for_link(uid, token):
    """The account a valid, unexpired, unused link belongs to, else None."""
    try:
        user = User.objects.filter(pk=force_str(urlsafe_base64_decode(uid)), is_active=True).first()
    except (ValueError, TypeError, OverflowError):
        return None
    return user if user and default_token_generator.check_token(user, token) else None


def _message(user) -> EmailMessage:
    name = user.first_name or user.username
    return EmailMessage(
        subject='Passwort zurücksetzen – Shifteroo',
        body=(
            f'Hallo {name},\n\n'
            f'für Ihr Shifteroo-Konto „{user.username}“ wurde das Zurücksetzen des Passworts angefordert.\n\n'
            'Neues Passwort festlegen (der Link ist eine Stunde gültig):\n'
            f'{reset_link(user)}\n\n'
            'Wenn Sie das nicht angefordert haben, können Sie diese E-Mail ignorieren. '
            'Ihr Passwort bleibt dann unverändert.\n\n'
            'Shifteroo\n'
        ),
        to=[user.email],
    )


def _send(message):
    try:
        message.send()
    except Exception:  # the visitor was already answered; the mail server's problem goes to the log
        logger.exception('Could not send password reset mail')


def send_reset_mails(email: str) -> None:
    """Mails every active account with this address. Says nothing about whether any exists."""
    key = f'pw_reset_mails:{email.strip().lower()}'
    for user in User.objects.filter(email__iexact=email.strip(), is_active=True):
        if counters.get(key, 0) >= MAILS_PER_ADDRESS:
            return
        counters.set(key, counters.get(key, 0) + 1, 3600)
        message = _message(user)
        # Sending takes a moment: doing it inline would reveal which addresses exist.
        if settings.SEND_EMAIL_IN_BACKGROUND:
            threading.Thread(target=_send, args=(message,), daemon=True).start()
        else:
            _send(message)
