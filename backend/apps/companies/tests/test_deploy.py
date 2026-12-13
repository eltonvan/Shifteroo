import tempfile
from pathlib import Path

from django.test import RequestFactory, SimpleTestCase, override_settings

from apps.companies.middleware import ClientIPMiddleware


class ClientIPTests(SimpleTestCase):
    def address(self, **meta):
        request = RequestFactory().get('/', REMOTE_ADDR='172.18.0.5', **meta)
        ClientIPMiddleware(lambda r: None)(request)
        return request.META['REMOTE_ADDR']

    @override_settings(CLIENT_IP_HEADER='HTTP_CF_CONNECTING_IP')
    def test_takes_the_visitor_address_from_the_proxy(self):
        self.assertEqual(self.address(HTTP_CF_CONNECTING_IP='203.0.113.7'), '203.0.113.7')
        self.assertEqual(self.address(HTTP_CF_CONNECTING_IP='nonsense'), '172.18.0.5')

    @override_settings(CLIENT_IP_HEADER='')
    def test_ignores_the_header_unless_configured(self):
        self.assertEqual(self.address(HTTP_CF_CONNECTING_IP='203.0.113.7'), '172.18.0.5')


class WebAppAddressTests(SimpleTestCase):
    def test_app_pages_get_the_web_app_and_api_addresses_do_not(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'index.html').write_text('<div id="root"></div>')
            with override_settings(FRONTEND_DIST=Path(folder)):
                for url in ('/kiosk', '/app', '/tap?t=x', '/settings/location/basic-info'):
                    response = self.client.get(url)
                    self.assertEqual(response.status_code, 200, url)
                    self.assertIn(b'root', b''.join(response.streaming_content))
                self.assertEqual(self.client.get('/api/nothing').status_code, 404)


class AndroidAppTests(SimpleTestCase):
    def test_the_installed_app_may_call_the_api(self):
        response = self.client.options(
            '/api/auth/login/', HTTP_ORIGIN='https://localhost',
            HTTP_ACCESS_CONTROL_REQUEST_METHOD='POST',
        )
        self.assertEqual(response['access-control-allow-origin'], 'https://localhost')
