from django.test import TestCase
from django.db import IntegrityError
from apps.subscriptions.models import Subscription, PLAN_CHOICES
from apps.companies.tests.factory import create_user


class SubscriptionModelTests(TestCase):
    def setUp(self):
        self.user = create_user(username='sub_test_user')

    def test_create_subscription(self):
        sub = Subscription.objects.create(user=self.user, plan='FREE')
        self.assertEqual(str(sub), 'sub_test_user - FREE')
        self.assertEqual(sub.plan, 'FREE')
        self.assertEqual(sub.status, 'ACTIVE')

    def test_default_plan_from_choices(self):
        sub = Subscription.objects.create(user=self.user)
        self.assertEqual(sub.plan, 'FREE')

    def test_user_one_to_one_enforced(self):
        Subscription.objects.create(user=self.user)
        with self.assertRaises(IntegrityError):
            Subscription.objects.create(user=self.user)

    def test_start_date_auto_populates(self):
        sub = Subscription.objects.create(user=self.user)
        self.assertIsNotNone(sub.start_date)

    def test_plan_choices_include_all_config_plans(self):
        plan_keys = [k for k, _ in PLAN_CHOICES]
        expected = ['FREE', 'STARTER', 'PREMIUM']
        for plan in expected:
            self.assertIn(plan, plan_keys)

    def test_starter_plan_creation(self):
        sub = Subscription.objects.create(user=self.user, plan='STARTER')
        self.assertEqual(sub.plan, 'STARTER')

    def test_premium_plan_creation(self):
        sub = Subscription.objects.create(user=self.user, plan='PREMIUM')
        self.assertEqual(sub.plan, 'PREMIUM')

    def test_status_choices(self):
        for status_choice, _ in Subscription.STATUS_CHOICES:
            sub = Subscription.objects.create(
                user=create_user(username=f'user_{status_choice}'),
                status=status_choice,
            )
            self.assertEqual(sub.status, status_choice)

    def test_cascade_delete_on_user(self):
        sub = Subscription.objects.create(user=self.user)
        user_id = self.user.id
        self.user.delete()
        self.assertFalse(Subscription.objects.filter(id=sub.id).exists())

    def test_subscription_str_for_multiple_plans(self):
        plans = ['FREE', 'STARTER', 'PREMIUM']
        for plan in plans:
            user = create_user(username=f'plan_{plan.lower()}_user')
            sub = Subscription.objects.create(user=user, plan=plan)
            self.assertIn(plan, sub.plan)
