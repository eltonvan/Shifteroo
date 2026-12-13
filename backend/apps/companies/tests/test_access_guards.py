"""New endpoints must opt in to tenant scoping and roles."""
from django.test import SimpleTestCase
from rest_framework import serializers

from apps.companies.base import ScopedPrimaryKeyRelatedField, TenantViewSetMixin
from apps.companies.urls import router as companies_router
from apps.companies.views import CompanyViewSet
from apps.tasks.urls import router as tasks_router

VIEWSETS = [viewset for router in (companies_router, tasks_router) for _, viewset, _ in router.registry]


class AccessGuardTests(SimpleTestCase):
    def test_every_viewset_is_scoped_and_has_a_policy(self):
        for viewset in VIEWSETS:
            with self.subTest(viewset=viewset.__name__):
                if viewset is not CompanyViewSet:
                    self.assertTrue(issubclass(viewset, TenantViewSetMixin))
                self.assertTrue(viewset.role_policy)

    def test_writable_relations_are_scoped_and_secrets_hidden(self):
        for viewset in VIEWSETS:
            fields = viewset.serializer_class().fields
            for name, field in fields.items():
                with self.subTest(viewset=viewset.__name__, field=name):
                    self.assertNotIn(name, ('device_token', 'pin_hash', 'pin_lookup'))
                    related = getattr(field, 'child_relation', field)
                    if isinstance(related, serializers.RelatedField) and not field.read_only:
                        self.assertIsInstance(related, ScopedPrimaryKeyRelatedField)
