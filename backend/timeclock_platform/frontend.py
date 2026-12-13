from django.conf import settings
from django.http import FileResponse, Http404


def spa(request):
    """Every page address of the web app is answered by its index.html."""
    index = settings.FRONTEND_DIST / 'index.html'
    if not index.is_file():
        raise Http404('Frontend not built.')
    response = FileResponse(index.open('rb'), content_type='text/html')
    response['Cache-Control'] = 'no-cache'
    return response
