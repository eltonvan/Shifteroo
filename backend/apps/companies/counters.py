"""Storage for security counters (failed logins, PIN guesses, mails sent).

Kept apart from the request throttles: those create a row per visitor, and a full cache drops
rows, which would end a running login lock.
"""
from django.core.cache import caches
from django.utils.connection import ConnectionProxy

counters = ConnectionProxy(caches, 'counters')
