from django.test import TestCase
from django.contrib.auth.models import User
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate
from rest_framework.request import Request
from apps.companies.tests.factory import setup_full_test_context
from apps.companies.views import TimeEntryViewSet
from apps.companies.tenant import get_current_company
from rest_framework.exceptions import PermissionDenied, ValidationError


class TenantContextTests(TestCase):

    def setUp(self):
        ctx = setup_full_test_context()
        self.company_a = ctx['company_a']
        self.company_b = ctx['company_b']
        self.user_a = ctx['user_a']
        self.user_b = ctx['user_b']
        self.profile_a = ctx['profile_a']
        self.profile_b = ctx['profile_b']

        self.superuser = User.objects.create_superuser(
            username='platform_admin', email='admin@platform.de', password='pass',
        )

        self.client = APIClient()
        self.factory = APIRequestFactory()

    @staticmethod
    def _drf_request(wsgi_request, user=None):
        drf = Request(wsgi_request)
        if user is not None:
            drf.user = user
        return drf

    # ── get_current_company unit tests ────────────────────────────

    def test_normal_user_returns_own_company(self):
        request = self._drf_request(self.factory.get('/'), user=self.user_a)
        company = get_current_company(request)
        self.assertEqual(company, self.company_a)

    def test_normal_user_ignores_company_id_param(self):
        request = self._drf_request(
            self.factory.get('/?company_id=' + str(self.company_b.id)),
            user=self.user_a,
        )
        company = get_current_company(request)
        self.assertEqual(company, self.company_a)

    def test_normal_user_ignores_x_company_id_header(self):
        request = self._drf_request(
            self.factory.get('/', HTTP_X_COMPANY_ID=str(self.company_b.id)),
            user=self.user_a,
        )
        company = get_current_company(request)
        self.assertEqual(company, self.company_a)

    def test_superuser_with_no_override_returns_none(self):
        request = self._drf_request(self.factory.get('/'), user=self.superuser)
        company = get_current_company(request)
        self.assertIsNone(company)

    def test_superuser_with_company_id_query_param(self):
        request = self._drf_request(
            self.factory.get('/?company_id=' + str(self.company_b.id)),
            user=self.superuser,
        )
        company = get_current_company(request)
        self.assertEqual(company, self.company_b)

    def test_superuser_with_x_company_id_header(self):
        request = self._drf_request(
            self.factory.get('/', HTTP_X_COMPANY_ID=str(self.company_a.id)),
            user=self.superuser,
        )
        company = get_current_company(request)
        self.assertEqual(company, self.company_a)

    def test_superuser_with_invalid_company_id_raises(self):
        request = self._drf_request(
            self.factory.get('/?company_id=99999'),
            user=self.superuser,
        )
        with self.assertRaises(ValidationError):
            get_current_company(request)

    def test_unauthenticated_returns_none(self):
        request = self._drf_request(self.factory.get('/'))
        company = get_current_company(request)
        self.assertIsNone(company)

    def test_unauthenticated_required_raises(self):
        request = self._drf_request(self.factory.get('/'))
        with self.assertRaises(PermissionDenied):
            get_current_company(request, required=True)

    def test_employee_without_profile_raises_when_required(self):
        orphan = User.objects.create_user(username='orphan', password='pass')
        request = self._drf_request(self.factory.get('/'), user=orphan)
        with self.assertRaises(PermissionDenied):
            get_current_company(request, required=True)

    # ── ViewSet isolation tests ────────────────────────────────────

    def _call_viewset(self, viewset_cls, user=None, query_string='', **headers):
        wsgi = self.factory.get('/' + query_string, **headers)
        if user is not None:
            force_authenticate(wsgi, user=user)
        view = viewset_cls.as_view({'get': 'list'})
        return view(wsgi)

    def test_employee_cannot_see_other_company_with_company_id_param(self):
        from apps.companies.tests.factory import create_time_entry
        create_time_entry(self.profile_a)
        create_time_entry(self.profile_b)

        response = self._call_viewset(
            TimeEntryViewSet, user=self.user_a,
            query_string='?company_id=' + str(self.company_b.id),
        )
        results = response.data.get('results', response.data)
        employee_ids = {r['employee'] for r in results}
        self.assertIn(self.profile_a.id, employee_ids)
        self.assertNotIn(self.profile_b.id, employee_ids)

    def test_superuser_sees_all_companies_without_override(self):
        from apps.companies.tests.factory import create_time_entry
        create_time_entry(self.profile_a)
        create_time_entry(self.profile_b)

        response = self._call_viewset(TimeEntryViewSet, user=self.superuser)
        results = response.data.get('results', response.data)
        employee_ids = {r['employee'] for r in results}
        self.assertIn(self.profile_a.id, employee_ids)
        self.assertIn(self.profile_b.id, employee_ids)

    def test_superuser_masquerade_company_a(self):
        from apps.companies.tests.factory import create_time_entry
        create_time_entry(self.profile_a)
        create_time_entry(self.profile_b)

        response = self._call_viewset(
            TimeEntryViewSet, user=self.superuser,
            query_string='?company_id=' + str(self.company_a.id),
        )
        results = response.data.get('results', response.data)
        employee_ids = {r['employee'] for r in results}
        self.assertIn(self.profile_a.id, employee_ids)
        self.assertNotIn(self.profile_b.id, employee_ids)

    def test_superuser_masquerade_company_b(self):
        from apps.companies.tests.factory import create_time_entry
        create_time_entry(self.profile_a)
        create_time_entry(self.profile_b)

        response = self._call_viewset(
            TimeEntryViewSet, user=self.superuser,
            query_string='?company_id=' + str(self.company_b.id),
        )
        results = response.data.get('results', response.data)
        employee_ids = {r['employee'] for r in results}
        self.assertNotIn(self.profile_a.id, employee_ids)
        self.assertIn(self.profile_b.id, employee_ids)