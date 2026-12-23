from datetime import timedelta

from django.test import RequestFactory, TestCase, override_settings
from django.utils import timezone
import ipaddress

from apps.companies.middleware import ClientIPMiddleware, ContentSecurityPolicyMiddleware
from apps.companies.models import pin_lookup_hash
from .factory import create_company, setup_role_context, api_client


def echo(request):
    from django.http import HttpResponse
    return HttpResponse(request.META['REMOTE_ADDR'])


class ClientIPTests(TestCase):
    def call(self, remote, header_value='198.51.100.7'):
        request = RequestFactory().get('/', REMOTE_ADDR=remote, HTTP_CF_CONNECTING_IP=header_value)
        return ClientIPMiddleware(echo)(request).content.decode()

    @override_settings(CLIENT_IP_HEADER='HTTP_CF_CONNECTING_IP',
                       TRUSTED_PROXY_NETWORKS=[ipaddress.ip_network('172.18.0.5/32')])
    def test_header_is_only_believed_from_the_proxy(self):
        self.assertEqual(self.call('172.18.0.5'), '198.51.100.7')
        self.assertEqual(self.call('172.18.0.9'), '172.18.0.9')  # another container: header ignored

    @override_settings(CLIENT_IP_HEADER='HTTP_CF_CONNECTING_IP', TRUSTED_PROXY_NETWORKS=[])
    def test_without_a_list_of_proxies_the_header_is_still_used(self):
        self.assertEqual(self.call('172.18.0.9'), '198.51.100.7')

    @override_settings(CLIENT_IP_HEADER='HTTP_CF_CONNECTING_IP', TRUSTED_PROXY_NETWORKS=[])
    def test_garbage_in_the_header_is_ignored(self):
        self.assertEqual(self.call('172.18.0.9', 'not-an-ip'), '172.18.0.9')


class ContentSecurityPolicyTests(TestCase):
    def test_pages_carry_the_policy_but_not_the_api_docs(self):
        from django.http import HttpResponse
        middleware = ContentSecurityPolicyMiddleware(lambda request: HttpResponse('x'))
        page = middleware(RequestFactory().get('/dashboard'))
        self.assertIn("script-src 'self'", page['Content-Security-Policy'])
        self.assertIn("object-src 'none'", page['Content-Security-Policy'])
        docs = middleware(RequestFactory().get('/api/docs/'))
        self.assertNotIn('Content-Security-Policy', docs)


class PinLookupTests(TestCase):
    def test_lookup_is_keyed_and_per_company(self):
        import hashlib
        self.assertNotEqual(pin_lookup_hash(1, '123456'), hashlib.sha256(b'1:123456').hexdigest())
        self.assertNotEqual(pin_lookup_hash(1, '123456'), pin_lookup_hash(2, '123456'))
        with override_settings(SECRET_KEY='another-secret-key-for-test'):
            self.assertNotEqual(pin_lookup_hash(1, '123456'), pin_lookup_hash(1, '123456') + 'x')


class TaxIdTests(TestCase):
    def test_second_company_with_the_same_tax_id_can_be_created(self):
        from django.contrib.auth.models import User
        payload = {'name': 'Zweite GmbH', 'address': 'a', 'tax_id': 'DE111',
                   'location': {'name': 'HQ', 'address': 'a'}}
        create_company(tax_id='DE111')
        client = api_client(User.objects.create_user(username='founder2', password='x' * 12))
        self.assertEqual(client.post('/api/onboarding/company/', payload, format='json').status_code, 201)


class ReportRangeTests(TestCase):
    def setUp(self):
        self.__dict__.update(setup_role_context())
        self.as_owner = api_client(self.owner.user)

    def test_report_range_is_limited(self):
        url = '/api/reports/timesheet-export/?start_date=2000-01-01&end_date=2026-01-01'
        response = self.as_owner.get(url)
        self.assertEqual(response.status_code, 400, response.content)

    def test_compliance_range_is_limited(self):
        response = self.as_owner.get('/api/timeentries/compliance/?date_from=2000-01-01&date_to=2026-01-01')
        self.assertEqual(response.status_code, 400)


class FullUpdateKeepsApprovalHonestTests(TestCase):
    def setUp(self):
        self.__dict__.update(setup_role_context())
        self.as_owner = api_client(self.owner.user)
        from .factory import create_time_entry
        start = (timezone.now() - timedelta(days=2)).replace(hour=8, minute=0, second=0, microsecond=0)
        self.entry = create_time_entry(self.emp1, clock_in=start, clock_out=start + timedelta(hours=5))
        self.entry.status = 'APPROVED'
        self.entry.approved_by = self.sup.user
        self.entry.save()
        self.start = start

    def test_put_with_changed_times_and_repeated_status_resets_the_approval(self):
        response = self.as_owner.put(f'/api/timeentries/{self.entry.id}/', {
            'employee': self.emp1.id, 'clock_in': self.start.isoformat(),
            'clock_out': (self.start + timedelta(hours=6)).isoformat(),
            'break_minutes': 0, 'status': 'APPROVED', 'reason': 'Ausstempeln vergessen',
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.entry.refresh_from_db()
        self.assertEqual((self.entry.status, self.entry.approved_by), ('PENDING', None))
