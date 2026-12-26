from rest_framework import status
from rest_framework.response import Response
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from django.contrib.auth import logout
from django.contrib.auth.models import User
from django.core import signing
from django.db import IntegrityError, transaction
from drf_spectacular.utils import extend_schema
from django.conf import settings
from rest_framework.decorators import authentication_classes, throttle_classes
from rest_framework.throttling import SimpleRateThrottle
from apps.companies.throttling import VisitorIdent
from apps.companies.utils import unused_username
from apps.subscriptions.access import billing_enabled, live_mode
from .captcha import captcha_enabled, captcha_passed
from .google import GoogleError, claims_for_code, google_enabled, redirect_uri
from .models import AuthToken, GoogleIdentity
from .password_reset import GENERIC_ANSWER, send_reset_mails
from .serializers import (
    UserSerializer, RegisterSerializer, LoginSerializer, ChangePasswordSerializer,
    AuthTokenResponseSerializer, MessageSerializer, ForcePasswordResetSerializer,
    GoogleErrorSerializer, GoogleLinkSerializer, GoogleLoginSerializer, CurrentUserSerializer,
    PasswordResetRequestSerializer, PasswordResetConfirmSerializer, TERMS_REQUIRED, record_terms,
)


@extend_schema(responses={200: None})
@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def public_config(request):
    """Settings the sign-up form needs before anyone is signed in."""
    return Response({
        'turnstile_site_key': settings.TURNSTILE_SITE_KEY if captcha_enabled() else '',
        'terms_version': settings.TERMS_VERSION,
        'google_client_id': settings.GOOGLE_CLIENT_ID if google_enabled() else '',
        'google_redirect_uri': redirect_uri() if google_enabled() else '',
        # Real orders are possible (not Stripe's test mode).
        'billing_live': billing_enabled() and live_mode(),
    })


@extend_schema(
    request=RegisterSerializer,
    responses={201: AuthTokenResponseSerializer, 400: RegisterSerializer},
)
@api_view(['POST'])
@permission_classes([AllowAny])
def register(request):
    if not captcha_passed(request.data.get('turnstile_token'), request.META.get('REMOTE_ADDR')):
        return Response({'captcha': ['Bitte die Sicherheitsprüfung abschließen.']}, status=status.HTTP_400_BAD_REQUEST)
    serializer = RegisterSerializer(data=request.data)
    if serializer.is_valid():
        user = serializer.save()
        token = AuthToken.objects.create(user=user)
        return Response({
            'token': token.raw_key,
            'user': UserSerializer(user).data
        }, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@extend_schema(
    request=LoginSerializer,
    responses={200: AuthTokenResponseSerializer, 400: LoginSerializer},
)
@api_view(['POST'])
@permission_classes([AllowAny])
def login_view(request):
    serializer = LoginSerializer(data=request.data, context={'request': request})
    if serializer.is_valid():
        return _session(serializer.validated_data['user'])
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# How long somebody may take to type the password that connects Google to their account.
LINK_SECONDS = 10 * 60
LINK_SALT = 'google-link'


def _session(user):
    """Signs this device in."""
    token = AuthToken.objects.create(user=user)
    profile = getattr(user, 'company_employeeprofile', None)
    return Response({
        'token': token.raw_key,
        'user': UserSerializer(user).data,
        'must_change_password': profile.must_change_password if profile else False,
    })


def _refuse(code, detail, http_status, **extra):
    return Response({'code': code, 'detail': detail, **extra}, status=http_status)


def _existing_account(accounts, sub):
    """Nobody ever proved to us that a password account's address is theirs, so the address alone
    does not open it: the password is asked for once, then Google is connected."""
    user = accounts[0]
    if len(accounts) > 1 or not user.is_active or user.is_superuser or hasattr(user, 'google_identity'):
        return _refuse('use_password', 'Zu dieser E-Mail gibt es ein Konto. Bitte mit Passwort anmelden.',
                       status.HTTP_409_CONFLICT)
    if not user.has_usable_password():
        return _refuse('use_password', 'Bitte zuerst über „Passwort vergessen“ ein Passwort festlegen.',
                       status.HTTP_409_CONFLICT)
    return _refuse(
        'link', 'Zu dieser E-Mail gibt es schon ein Konto. Bitte einmal das Shifteroo-Passwort eingeben, '
        'um Google damit zu verbinden.', status.HTTP_409_CONFLICT,
        link_token=signing.dumps({'user': user.pk, 'sub': sub}, salt=LINK_SALT))


@extend_schema(
    request=GoogleLoginSerializer,
    responses={200: AuthTokenResponseSerializer, 400: GoogleErrorSerializer, 403: GoogleErrorSerializer,
               404: GoogleErrorSerializer, 409: GoogleErrorSerializer},
)
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def google_login(request):
    """Exchange the one-time code from Google for a Shifteroo session."""
    if not google_enabled():
        return _refuse('off', 'Die Anmeldung mit Google ist nicht eingerichtet.', status.HTTP_404_NOT_FOUND)
    serializer = GoogleLoginSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    try:
        claims = claims_for_code(data['code'], data['code_verifier'])
    except GoogleError as error:
        return _refuse('failed', str(error), status.HTTP_400_BAD_REQUEST)

    identity = GoogleIdentity.objects.select_related('user').filter(sub=claims['sub']).first()
    if identity:
        if not identity.user.is_active or identity.user.is_superuser:
            return _refuse('blocked', 'Dieses Konto ist gesperrt.', status.HTTP_403_FORBIDDEN)
        return _session(identity.user)

    accounts = list(User.objects.filter(email__iexact=claims['email'])[:2])
    if accounts:
        return _existing_account(accounts, claims['sub'])
    if not data['sign_up']:
        return _refuse('no_account', 'Zu diesem Google-Konto gibt es noch kein Shifteroo-Konto. Bitte zuerst registrieren.',
                       status.HTTP_404_NOT_FOUND)
    if settings.TERMS_VERSION and not data['accept_terms']:
        return _refuse('terms', TERMS_REQUIRED, status.HTTP_400_BAD_REQUEST)
    try:
        with transaction.atomic():
            # Without a password argument the account gets an unusable one.
            user = User.objects.create_user(
                username=unused_username(claims['email']),
                email=claims['email'],
                first_name=(claims.get('given_name') or '')[:150],
                last_name=(claims.get('family_name') or '')[:150],
            )
            GoogleIdentity.objects.create(user=user, sub=claims['sub'])
            record_terms(user)
    except IntegrityError:  # the same sign-up twice at the same moment
        return _refuse('failed', 'Bitte noch einmal versuchen.', status.HTTP_409_CONFLICT)
    return _session(user)


@extend_schema(
    request=GoogleLinkSerializer,
    responses={200: AuthTokenResponseSerializer, 400: GoogleErrorSerializer, 409: GoogleErrorSerializer},
)
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def google_link(request):
    """Connects Google to an existing account, once its password is typed, and signs in."""
    serializer = GoogleLinkSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    try:
        link = signing.loads(serializer.validated_data['link_token'], salt=LINK_SALT, max_age=LINK_SECONDS)
    except signing.BadSignature:
        return _refuse('failed', 'Die Google-Anmeldung ist abgelaufen. Bitte noch einmal versuchen.',
                       status.HTTP_400_BAD_REQUEST)
    account = User.objects.filter(pk=link['user'], is_active=True, is_superuser=False).first()
    if account is None:
        return _refuse('blocked', 'Dieses Konto ist gesperrt.', status.HTTP_403_FORBIDDEN)
    # The normal login: wrong passwords count towards the same lock.
    login = LoginSerializer(data={'username': account.username, 'password': serializer.validated_data['password']},
                            context={'request': request})
    if not login.is_valid() or login.validated_data['user'].pk != account.pk:
        return _refuse('wrong_password', 'Das Passwort ist falsch.', status.HTTP_400_BAD_REQUEST)
    try:
        with transaction.atomic():
            identity, _ = GoogleIdentity.objects.get_or_create(user=account, defaults={'sub': link['sub']})
    except IntegrityError:
        identity = None
    if identity is None or identity.sub != link['sub']:
        return _refuse('use_password', 'Dieses Konto ist schon mit einem anderen Google-Konto verbunden.',
                       status.HTTP_409_CONFLICT)
    return _session(account)


@extend_schema(request=None, responses={200: MessageSerializer})
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def logout_view(request):
    # Only this device: the others stay signed in.
    if isinstance(request.auth, AuthToken):
        request.auth.delete()
    logout(request)
    return Response({'message': 'Successfully logged out'}, status=status.HTTP_200_OK)


@extend_schema(responses={200: CurrentUserSerializer})
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_user(request):
    serializer = CurrentUserSerializer(request.user)
    return Response(serializer.data)


@extend_schema(
    request=ChangePasswordSerializer,
    responses={200: MessageSerializer, 400: ChangePasswordSerializer},
)
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def change_password(request):
    serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
    if serializer.is_valid():
        serializer.save()
        return Response({'message': 'Password changed successfully'}, status=status.HTTP_200_OK)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@extend_schema(
    request=ForcePasswordResetSerializer,
    responses={200: MessageSerializer, 400: ForcePasswordResetSerializer},
)
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def force_change_password(request):
    # No old password is asked for, so only allow it while a change is pending.
    profile = getattr(request.user, 'company_employeeprofile', None)
    if not profile or not profile.must_change_password:
        return Response({'detail': 'Es steht keine Passwortänderung aus.'}, status=status.HTTP_403_FORBIDDEN)
    serializer = ForcePasswordResetSerializer(data=request.data, context={'request': request})
    if serializer.is_valid():
        serializer.save()
        return Response({'message': 'Password changed successfully'}, status=status.HTTP_200_OK)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)



class PasswordResetThrottle(VisitorIdent, SimpleRateThrottle):
    scope = 'password_reset'

    def get_cache_key(self, request, view):
        return f'{self.scope}:{self.get_ident(request)}'


class PasswordResetConfirmThrottle(PasswordResetThrottle):
    scope = 'password_reset_confirm'


@extend_schema(request=PasswordResetRequestSerializer, responses={200: MessageSerializer})
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([PasswordResetThrottle])
def request_password_reset(request):
    """Mails a reset link. The answer is the same whether or not the address has an account."""
    serializer = PasswordResetRequestSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    if not captcha_passed(serializer.validated_data.get('turnstile_token'), request.META.get('REMOTE_ADDR')):
        return Response({'captcha': ['Bitte die Sicherheitsprüfung abschließen.']}, status=status.HTTP_400_BAD_REQUEST)
    send_reset_mails(serializer.validated_data['email'])
    return Response({'message': GENERIC_ANSWER})


@extend_schema(request=PasswordResetConfirmSerializer, responses={200: MessageSerializer})
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([PasswordResetConfirmThrottle])
def confirm_password_reset(request):
    """Sets the new password from a mailed link and signs the account out everywhere."""
    serializer = PasswordResetConfirmSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response({'message': 'Passwort geändert. Sie können sich jetzt anmelden.'})
