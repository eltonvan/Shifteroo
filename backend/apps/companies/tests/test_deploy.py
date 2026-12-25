import runpy
import tempfile
from pathlib import Path
from unittest.mock import patch

from django.conf import settings
from django.db import connection
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
from django.test.utils import CaptureQueriesContext

from apps.companies.middleware import ClientIPMiddleware
from apps.companies.tests.factory import api_client, create_employee_profile, create_user, setup_role_context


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
                for url in ('/kiosk', '/app', '/tap?t=x', '/kiosk/devices'):
                    response = self.client.get(url)
                    self.assertEqual(response.status_code, 200, url)
                    self.assertIn(b'root', b''.join(response.streaming_content))
                self.assertEqual(self.client.get('/api/nothing').status_code, 404)
                self.assertEqual(self.client.get('/assets/Employees-old.js').status_code, 404)


class HealthTests(TestCase):
    def test_answers_while_the_database_works(self):
        response = self.client.get('/api/health/')
        self.assertEqual((response.status_code, response.json()), (200, {'status': 'ok'}))

    def test_the_container_check_uses_an_allowed_host(self):
        with patch.dict('os.environ', {'CANONICAL_HOST': 'shop.example'}), patch('urllib.request.urlopen') as urlopen:
            runpy.run_path(str(settings.BASE_DIR / 'healthcheck.py'))
        self.assertEqual(urlopen.call_args[0][0].get_header('Host'), 'shop.example')


class QueryCountTests(TestCase):
    def test_a_list_costs_the_same_however_many_rows_it_has(self):
        ctx = setup_role_context()
        client = api_client(ctx['owner'])
        for n in range(5):
            create_employee_profile(create_user(username=f'q{n}'), ctx['company_a'], ctx['a1'])
        with CaptureQueriesContext(connection) as queries:
            client.get('/api/employees/')
        # Without the throttle counters, which production keeps in memory.
        own = [q['sql'] for q in queries if 'django_cache' not in q['sql'] and 'SAVEPOINT' not in q['sql']]
        self.assertEqual(len(own), 3, own)  # who is asking (company and location included), count, rows


class UpdateTests(SimpleTestCase):
    def test_the_update_script_is_never_cached_in_between(self):
        for url, expected in [('/sw.js', 'private, no-cache'), ('/assets/index-abc.js', 'public')]:
            headers = {'Cache-Control': 'public'}
            settings.WHITENOISE_ADD_HEADERS_FUNCTION(headers, f'/app/web{url}', url)
            self.assertEqual(headers['Cache-Control'], expected)


class AndroidAppTests(SimpleTestCase):
    def test_the_installed_app_may_call_the_api(self):
        response = self.client.options(
            '/api/auth/login/', HTTP_ORIGIN='https://localhost',
            HTTP_ACCESS_CONTROL_REQUEST_METHOD='POST',
        )
        self.assertEqual(response['access-control-allow-origin'], 'https://localhost')


class CanonicalHostTests(SimpleTestCase):
    def get(self, host, path='/api/auth/config/?x=1', **settings_):
        with override_settings(CANONICAL_HOST='shifteroo.de', ALLOWED_HOSTS=['shifteroo.de', 'www.shifteroo.de'], **settings_):
            return self.client.get(path, HTTP_HOST=host, secure=True)

    def test_www_goes_to_the_bare_domain_keeping_path_and_query(self):
        response = self.get('www.shifteroo.de')
        self.assertEqual(response.status_code, 301)
        self.assertEqual(response['Location'], 'https://shifteroo.de/api/auth/config/?x=1')

    def test_the_bare_domain_is_served(self):
        self.assertEqual(self.get('shifteroo.de').status_code, 200)

    def test_nothing_changes_when_not_configured(self):
        with override_settings(CANONICAL_HOST='', ALLOWED_HOSTS=['www.shifteroo.de']):
            self.assertEqual(self.client.get('/api/auth/config/', HTTP_HOST='www.shifteroo.de').status_code, 200)
