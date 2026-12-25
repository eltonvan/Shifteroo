from django.conf import settings
from django.http import FileResponse, Http404


def add_file_headers(headers, path, url):
    """Cloudflare keeps .js files for hours: then browsers would not notice a new version."""
    if url in ('/sw.js', '/registerSW.js'):
        headers['Cache-Control'] = 'private, no-cache'


def spa(request):
    """Every page address of the web app is answered by its index.html."""
    index = settings.FRONTEND_DIST / 'index.html'
    if not index.is_file():
        raise Http404('Frontend not built.')
    response = FileResponse(index.open('rb'), content_type='text/html')
    response['Cache-Control'] = 'no-cache'
    return response
