"""Asks the running app inside the container whether it and its database answer (Dockerfile HEALTHCHECK)."""
import os
import urllib.request

host = os.environ.get('CANONICAL_HOST') or os.environ.get('ALLOWED_HOSTS', 'localhost').split(',')[0]
request = urllib.request.Request('http://127.0.0.1:8000/api/health/', headers={'Host': host.strip()})
urllib.request.urlopen(request, timeout=5)  # raises, and so fails, for anything but a good answer
