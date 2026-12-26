from rest_framework import serializers
from rest_framework.exceptions import Throttled
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth import authenticate
from django.conf import settings
from django.db import transaction

from apps.companies.counters import counters
from apps.companies.network import visitor
from apps.subscriptions.access import is_read_only

from .models import AuthToken, TermsAcceptance
from .password_reset import INVALID_LINK, user_for_link

def login_failure_key(username, address=None):
    name = username.strip().lower()
    base = f"login_failures:{name}:{counters.get(f'login_generation:{name}', 0)}"
    return f"{base}:{address}" if address else base


# Per account and visitor address: somebody typing the wrong password again and again is slowed
# down, but a stranger who only knows the username cannot lock the owner out of their own network.
LOGIN_FAILURE_LIMIT = 8
# Per account over all addresses: stops guessing spread over many addresses.
LOGIN_ACCOUNT_LIMIT = 40
LOGIN_LOCK_SECONDS = 15 * 60


def clear_login_failures(username):
    """A new password ends every lockout of that account: counters of the old generation are dropped."""
    name = username.strip().lower()
    counters.set(f'login_generation:{name}', counters.get(f'login_generation:{name}', 0) + 1, None)


TERMS_REQUIRED = 'Bitte AGB und Auftragsverarbeitung akzeptieren.'


def record_terms(user):
    if settings.TERMS_VERSION:
        TermsAcceptance.objects.create(user=user, version=settings.TERMS_VERSION)


def _sign_out_other_devices(request):
    """A new password ends every other session, e.g. a lost phone's."""
    AuthToken.objects.filter(user=request.user).exclude(pk=getattr(request.auth, 'pk', None)).delete()

def _clear_password_flag(user):
    profile = getattr(user, 'company_employeeprofile', None)
    if profile and profile.must_change_password:
        profile.must_change_password = False
        profile.save(update_fields=['must_change_password'])


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'first_name', 'last_name')

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, validators=[validate_password])
    password_confirm = serializers.CharField(write_only=True)

    email = serializers.EmailField()
    accept_terms = serializers.BooleanField(write_only=True, default=False)

    class Meta:
        model = User
        fields = ('username', 'email', 'password', 'password_confirm', 'first_name', 'last_name', 'accept_terms')

    def validate_accept_terms(self, value):
        if settings.TERMS_VERSION and not value:
            raise serializers.ValidationError(TERMS_REQUIRED)
        return value

    def validate_email(self, value):
        # Logging in by email only works while an address belongs to exactly one account.
        if User.objects.filter(email__iexact=value.strip()).exists():
            raise serializers.ValidationError('Zu dieser E-Mail gibt es schon ein Konto.')
        return value.strip()

    def validate_username(self, value):
        # Otherwise somebody could take another person's address as their username.
        if '@' in value:
            raise serializers.ValidationError('Der Benutzername darf kein @ enthalten.')
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError('Dieser Benutzername ist vergeben.')
        return value

    def validate(self, attrs):
        if attrs['password'] != attrs['password_confirm']:
            raise serializers.ValidationError('Die Passwörter stimmen nicht überein')
        return attrs

    def create(self, validated_data):
        validated_data.pop('password_confirm')
        validated_data.pop('accept_terms', None)
        with transaction.atomic():
            user = User.objects.create_user(**validated_data)
            record_terms(user)
        return user

def resolve_login(identifier):
    """The account a typed username or email address belongs to, or None.

    Capitalisation is ignored (phones capitalise the first letter). An email only
    counts when exactly one active account has it, so it can never pick the wrong person.
    It comes before usernames: an older username may look like somebody else's address.
    """
    identifier = identifier.strip()
    if '@' in identifier:
        by_mail = list(User.objects.filter(email__iexact=identifier, is_active=True)[:2])
        if len(by_mail) == 1:
            return by_mail[0]
    exact = User.objects.filter(username=identifier).first()
    if exact:
        return exact
    same_name = list(User.objects.filter(username__iexact=identifier)[:2])
    if len(same_name) == 1:
        return same_name[0]
    return None


class LoginSerializer(serializers.Serializer):
    # Called "username" for the apps' sake; it takes the username or the email address.
    username = serializers.CharField()
    password = serializers.CharField()

    def validate(self, attrs):
        account = resolve_login(attrs['username'])
        name = account.username if account else attrs['username'].strip()
        # Counted per account, not per spelling, so guessing is slow however it is typed.
        request = self.context.get('request')
        address = visitor(request.META.get('REMOTE_ADDR') if request else None)
        key, account_key = login_failure_key(name, address), login_failure_key(name)
        if counters.get(key, 0) >= LOGIN_FAILURE_LIMIT or counters.get(account_key, 0) >= LOGIN_ACCOUNT_LIMIT:
            raise Throttled(detail='Zu viele fehlgeschlagene Anmeldungen. Bitte in 15 Minuten erneut versuchen.')
        user = authenticate(username=name, password=attrs['password'])
        if not user:
            for counter in (key, account_key):
                counters.set(counter, counters.get(counter, 0) + 1, LOGIN_LOCK_SECONDS)
            raise serializers.ValidationError('Benutzername oder Passwort ist falsch')
        counters.delete(key)
        attrs['user'] = user
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, validators=[validate_password])

    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Das aktuelle Passwort ist falsch')
        return value

    def validate_new_password(self, value):
        # You can add additional validation rules here
        validate_password(value)
        return value

    def save(self, **kwargs):
        user = self.context['request'].user
        user.set_password(self.validated_data['new_password'])
        user.save()
        _clear_password_flag(user)
        _sign_out_other_devices(self.context['request'])


class MembershipSerializer(serializers.Serializer):
    company_id = serializers.IntegerField()
    company_name = serializers.CharField()
    role = serializers.CharField()
    location_id = serializers.IntegerField()
    must_change_password = serializers.BooleanField()


def membership_of(user):
    """What the frontend needs to know to show the right screens."""
    profile = getattr(user, 'company_employeeprofile', None)
    if not profile:
        return None
    return {
        'company_id': profile.company_id,
        'company_name': profile.company.name,
        'role': profile.role,
        'location_id': profile.location_id,
        'must_change_password': profile.must_change_password,
        'read_only': is_read_only(profile.company),
    }


class CurrentUserSerializer(UserSerializer):
    membership = serializers.SerializerMethodField()

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ('membership',)

    def get_membership(self, user) -> dict:
        return membership_of(user)


class AuthTokenResponseSerializer(serializers.Serializer):
    token = serializers.CharField()
    user = UserSerializer()
    must_change_password = serializers.BooleanField(required=False)


class MessageSerializer(serializers.Serializer):
    message = serializers.CharField()


class GoogleLoginSerializer(serializers.Serializer):
    code = serializers.CharField(write_only=True, max_length=2000)
    code_verifier = serializers.CharField(write_only=True, min_length=43, max_length=128)
    # Only the sign-up form creates accounts: a mistaken click on "Anmelden" must not.
    sign_up = serializers.BooleanField(write_only=True, default=False)
    accept_terms = serializers.BooleanField(write_only=True, default=False)


class GoogleErrorSerializer(serializers.Serializer):
    # link (password needed once), no_account, terms, use_password, wrong_password, blocked, failed, off
    code = serializers.CharField()
    detail = serializers.CharField()
    link_token = serializers.CharField(required=False)


class GoogleLinkSerializer(serializers.Serializer):
    link_token = serializers.CharField(write_only=True)
    password = serializers.CharField(write_only=True)


class ForcePasswordResetSerializer(serializers.Serializer):
    new_password = serializers.CharField(write_only=True, validators=[validate_password])
    new_password_confirm = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs['new_password'] != attrs['new_password_confirm']:
            raise serializers.ValidationError('Die Passwörter stimmen nicht überein')
        return attrs

    def save(self, **kwargs):
        user = self.context['request'].user
        user.set_password(self.validated_data['new_password'])
        user.save(update_fields=['password'])
        _clear_password_flag(user)
        _sign_out_other_devices(self.context['request'])
        return user


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()
    turnstile_token = serializers.CharField(required=False, allow_blank=True, write_only=True)


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)
    new_password_confirm = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = user_for_link(attrs['uid'], attrs['token'])
        if user is None:
            raise serializers.ValidationError({'token': INVALID_LINK})
        if attrs['new_password'] != attrs['new_password_confirm']:
            raise serializers.ValidationError({'new_password_confirm': 'Die Passwörter stimmen nicht überein'})
        validate_password(attrs['new_password'], user)
        attrs['user'] = user
        return attrs

    def save(self, **kwargs):
        user = self.validated_data['user']
        user.set_password(self.validated_data['new_password'])
        user.save(update_fields=['password'])
        _clear_password_flag(user)
        # Whoever had the old password (or a stolen session) is out; a lockout no longer applies.
        AuthToken.objects.filter(user=user).delete()
        clear_login_failures(user.username)
        return user
