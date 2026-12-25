import logging

import stripe
from django.conf import settings
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import (
    api_view, authentication_classes, permission_classes, throttle_classes,
)
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.authentication.models import TermsAcceptance
from apps.authentication.serializers import TERMS_REQUIRED, record_terms
from apps.companies.access import OWNERS, get_membership
from apps.companies.permissions import IsTenantMember, require_roles

from . import billing, pricing
from .access import billing_enabled, is_read_only, live_mode, trial_ends_at
from .models import Subscription

logger = logging.getLogger(__name__)

OWNER_ONLY = [IsAuthenticated, IsTenantMember, require_roles(OWNERS)]
_URL = inline_serializer('BillingRedirect', {'url': serializers.URLField()})


def _require_billing():
    if not billing_enabled():
        raise NotFound('Die Buchung ist noch nicht freigeschaltet.')


def _terms_missing(user) -> bool:
    version = settings.TERMS_VERSION
    return bool(version) and not TermsAcceptance.objects.filter(user=user, version=version).exists()


@extend_schema(responses={200: inline_serializer('BillingStatus', {
    'enabled': serializers.BooleanField(),
    'test_mode': serializers.BooleanField(),
    'status': serializers.CharField(allow_blank=True),
    'subscribed': serializers.BooleanField(),
    'read_only': serializers.BooleanField(),
    'trial_ends_at': serializers.DateTimeField(),
    'active_employees': serializers.IntegerField(),
    'billed_employees': serializers.IntegerField(),
    'min_employees': serializers.IntegerField(),
    'intro': serializers.BooleanField(help_text='The introductory price applies to the next invoice, or to an order placed now.'),
    'intro_ends_at': serializers.DateTimeField(allow_null=True),
    'intro_monthly_cents': serializers.IntegerField(),
    'regular_monthly_cents': serializers.IntegerField(),
    'vat_percent': serializers.IntegerField(),
    'current_period_end': serializers.DateTimeField(allow_null=True),
    'cancel_at': serializers.DateTimeField(allow_null=True),
    'has_customer': serializers.BooleanField(),
    'terms_required': serializers.BooleanField(),
})})
@api_view(['GET'])
@permission_classes(OWNER_ONLY)
def status(request):
    """The owner's billing page. `?refresh=1` asks Stripe first, e.g. right after an order."""
    company = get_membership(request).company
    record = Subscription.objects.filter(company=company, livemode=live_mode()).first()
    if billing_enabled() and record and request.query_params.get('refresh'):
        try:
            record = billing.sync(company)
        except stripe.StripeError:
            logger.exception('Could not refresh the subscription of company %s', company.pk)
    subscribed = bool(record and record.status in Subscription.LIVE_STATUSES)
    seats = billing.billed_seats(company)
    intro_ends_at = record.intro_ends_at if record else None
    intro = (bool(intro_ends_at and record.current_period_end and record.current_period_end < intro_ends_at)
             if subscribed else billing.intro_available(record))
    return Response({
        'enabled': billing_enabled(),
        'test_mode': not live_mode(),
        'status': record.status if record else '',
        'subscribed': subscribed,
        'read_only': is_read_only(company),
        'trial_ends_at': trial_ends_at(company),
        'active_employees': billing.active_seats(company),
        'billed_employees': seats,
        'min_employees': pricing.MIN_SEATS,
        'intro': intro,
        'intro_ends_at': intro_ends_at,
        'intro_monthly_cents': pricing.monthly_cents(seats, intro=True),
        'regular_monthly_cents': pricing.monthly_cents(seats),
        'vat_percent': pricing.VAT_PERCENT,
        'current_period_end': record.current_period_end if record else None,
        'cancel_at': record.cancel_at if record else None,
        'has_customer': bool(record and record.stripe_customer_id),
        'terms_required': _terms_missing(request.user),
    })


@extend_schema(request=inline_serializer('BillingOrder', {'accept_terms': serializers.BooleanField(required=False)}),
               responses={200: _URL})
@api_view(['POST'])
@permission_classes(OWNER_ONLY)
def checkout(request):
    """Address of Stripe's order page for this company."""
    _require_billing()
    if _terms_missing(request.user):
        if request.data.get('accept_terms') is not True:
            raise ValidationError({'detail': TERMS_REQUIRED})
        record_terms(request.user)
    return Response({'url': billing.checkout_url(get_membership(request).company, request.user)})


@extend_schema(request=None, responses={200: _URL})
@api_view(['POST'])
@permission_classes(OWNER_ONLY)
def portal(request):
    """Address of Stripe's page for invoices, payment method and cancellation."""
    _require_billing()
    return Response({'url': billing.portal_url(get_membership(request).company)})


@extend_schema(exclude=True)
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def webhook(request):
    """Called by Stripe. Only the signature says that it really is Stripe."""
    if not settings.STRIPE_SECRET_KEY or not settings.STRIPE_WEBHOOK_SECRET:
        raise NotFound()
    try:
        event = stripe.Webhook.construct_event(
            request.body, request.headers.get('Stripe-Signature', ''), settings.STRIPE_WEBHOOK_SECRET)
    except (ValueError, stripe.SignatureVerificationError):
        return Response(status=400)
    try:
        billing.handle_event(event.to_dict())
    except stripe.StripeError:
        logger.exception('Stripe event %s failed; Stripe will send it again', event.id)
        return Response(status=503)
    return Response({'received': True})
