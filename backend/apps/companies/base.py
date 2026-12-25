"""Base classes that make tenant scoping and roles the default."""
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated

from .access import get_membership, scope_queryset
from .permissions import IsTenantMember, NotReadOnly, RolePermission


class ScopedPrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """Only accepts objects the requester can reach."""

    def get_queryset(self):
        queryset = super().get_queryset()
        request = self.context.get('request')
        return scope_queryset(queryset, get_membership(request) if request else None)


class TenantModelSerializer(serializers.ModelSerializer):
    serializer_related_field = ScopedPrimaryKeyRelatedField

    owner_only_fields = ()    # only owners may send these
    private_fields = ()       # shown to owners and to the person themselves
    write_once_fields = ()    # cannot change after creation

    @property
    def membership(self):
        request = self.context.get('request')
        return get_membership(request) if request else None

    def to_internal_value(self, data):
        membership = self.membership
        restricted = sorted(set(self.owner_only_fields) & set(data))
        if restricted and not (membership and membership.is_owner):
            raise PermissionDenied(f'Das darf nur der Inhaber ändern: {", ".join(restricted)}')
        if self.instance is not None:
            locked = sorted(n for n in self.write_once_fields if n in data and self._changes(n, data[n]))
            if locked:
                raise serializers.ValidationError({name: 'Kann nicht geändert werden.' for name in locked})
        return super().to_internal_value(data)

    def _changes(self, name, value):
        """Whether `value` differs from the stored relation (PUT repeats it)."""
        field = self.fields.get(name)
        source = field.source if field else name.removesuffix('_id')
        return str(value) != str(getattr(self.instance, f'{source}_id'))

    def to_representation(self, instance):
        result = super().to_representation(instance)
        membership = self.membership
        is_self = bool(membership and membership.profile and membership.profile.pk == instance.pk)
        if not is_self and not (membership and membership.is_owner):
            for name in self.private_fields:
                result.pop(name, None)
        return result

    def merged(self, data, name):
        """Value after this write: the submitted one, else what is stored."""
        return data[name] if name in data else getattr(self.instance, name, None)


class TenantViewSetMixin:
    """Scopes `queryset` to the requester and enforces `role_policy`.

    role_policy maps action -> roles. Unlisted actions are denied.
    `own_path` names the field linking a row to an employee; without it
    employees see no rows.
    """
    permission_classes = [IsAuthenticated, IsTenantMember, RolePermission, NotReadOnly]
    role_policy = {}
    # Changes that stay possible after the trial, see NotReadOnly.
    read_only_actions = ()
    # Explicit opt-in: DRF's default allows sorting by hidden fields such as wages.
    ordering_fields = ()
    own_path = None

    @property
    def membership(self):
        return get_membership(self.request)

    def get_queryset(self):
        membership = self.membership
        queryset = scope_queryset(super().get_queryset(), membership)
        if membership and membership.is_employee:
            queryset = self.scope_employee(queryset, membership)
        return queryset

    def scope_employee(self, queryset, membership):
        if not self.own_path:
            return queryset.none()
        return queryset.filter(**{self.own_path: membership.profile})
