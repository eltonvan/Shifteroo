from rest_framework import status
from rest_framework.response import Response
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from .models import AuthToken
from django.contrib.auth import logout
from django.contrib.auth.models import User
from drf_spectacular.utils import extend_schema
from django.conf import settings
from rest_framework.decorators import authentication_classes, throttle_classes
from rest_framework.throttling import SimpleRateThrottle
from apps.companies.throttling import VisitorIdent
from apps.subscriptions.access import billing_enabled, live_mode
from .captcha import captcha_enabled, captcha_passed
from .password_reset import GENERIC_ANSWER, send_reset_mails
from .serializers import (
    UserSerializer, RegisterSerializer, LoginSerializer, ChangePasswordSerializer,
    AuthTokenResponseSerializer, MessageSerializer, ForcePasswordResetSerializer,
    GoogleLoginSerializer, CurrentUserSerializer,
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
        user = serializer.validated_data['user']
        token = AuthToken.objects.create(user=user)
        profile = getattr(user, 'company_employeeprofile', None)
        return Response({
            'token': token.raw_key,
            'user': UserSerializer(user).data,
            'must_change_password': profile.must_change_password if profile else False,
        })
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@extend_schema(
    request=GoogleLoginSerializer,
    responses={200: AuthTokenResponseSerializer, 400: GoogleLoginSerializer},
)
@api_view(['POST'])
@permission_classes([AllowAny])
def google_login(request):
    """Exchange a Google ID token for a Shifteroo auth token / user."""
    serializer = GoogleLoginSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    id_token = serializer.validated_data['id_token']

    if not settings.GOOGLE_CLIENT_ID:
        return Response(
            {'detail': 'Google OAuth is not configured (set GOOGLE_CLIENT_ID).'},
            status=status.HTTP_501_NOT_IMPLEMENTED,
        )

    try:
        from google.auth.transport import requests as google_requests
        from google.oauth2 import id_token as google_id_token
        idinfo = google_id_token.verify_oauth2_token(
            id_token,
            google_requests.Request(),
            settings.GOOGLE_CLIENT_ID,
        )
    except ValueError:
        return Response(
            {'detail': 'Ungültiges Google-Token.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if idinfo.get('aud') != settings.GOOGLE_CLIENT_ID:
        return Response(
            {'detail': 'Ungültiger Google-Absender.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    email = idinfo.get('email')
    if not email or not idinfo.get('email_verified'):
        return Response(
            {'detail': 'Keine bestätigte E-Mail im Google-Konto gefunden.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user = User.objects.filter(email__iexact=email).first()
    if user:
        # Password sign-ups never prove they own the address, so do not hand
        # such an account to whoever does. Invited staff are the exception.
        profile = getattr(user, 'company_employeeprofile', None)
        invited = profile is not None and profile.must_change_password
        if not user.is_active or user.is_superuser or (user.has_usable_password() and not invited):
            return Response(
                {'detail': 'Zu dieser E-Mail gibt es ein Konto. Bitte mit Passwort anmelden.'},
                status=status.HTTP_409_CONFLICT,
            )
    else:
        if settings.TERMS_VERSION and not serializer.validated_data['accept_terms']:
            return Response({'detail': TERMS_REQUIRED}, status=status.HTTP_400_BAD_REQUEST)
        username = email.split('@')[0]
        base = username
        n = 1
        while User.objects.filter(username=username).exists():
            n += 1
            username = f'{base}{n}'
        user = User.objects.create_user(
            username=username,
            email=email,
            first_name=idinfo.get('given_name', ''),
            last_name=idinfo.get('family_name', ''),
        )
        user.set_unusable_password()
        user.save(update_fields=['password'])
        record_terms(user)

    token = AuthToken.objects.create(user=user)
    profile = getattr(user, 'company_employeeprofile', None)
    return Response({
        'token': token.raw_key,
        'user': UserSerializer(user).data,
        'must_change_password': profile.must_change_password if profile else False,
    })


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
