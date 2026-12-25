from rest_framework import permissions

from apps.subscriptions.access import ReadOnly, is_read_only

from .access import get_membership


class IsTenantMember(permissions.BasePermission):
    message = 'Dieses Konto gehört zu keinem Betrieb.'

    def has_permission(self, request, view):
        membership = get_membership(request)
        if membership is None:
            return False
        if membership.must_change_password:
            self.message = 'Bitte zuerst das Passwort ändern.'
            return False
        return True


class RolePermission(permissions.BasePermission):
    """Checks `view.role_policy[view.action]`. Anything unlisted is denied."""

    def has_permission(self, request, view):
        if not hasattr(view, 'action'):
            return False
        if view.action is None:
            return True  # method not mapped: DRF answers 405
        membership = get_membership(request)
        allowed = view.role_policy.get(view.action, frozenset())
        if view.action == 'metadata':
            return membership is not None
        return membership is not None and membership.role in allowed


class NotReadOnly(permissions.BasePermission):
    """After the trial, without a subscription, viewsets refuse changes.

    Clocking, export, sign-in and billing do not use this class and keep working. A viewset lists
    the actions that must stay possible in `read_only_actions`.
    """

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS or view.action in getattr(view, 'read_only_actions', ()):
            return True
        membership = get_membership(request)
        # A superuser acting for a company (no profile) is the operator, not the customer.
        if membership and membership.profile and is_read_only(membership.company):
            raise ReadOnly()
        return True


def require_roles(roles):
    """Permission class for function views."""

    class HasRole(permissions.BasePermission):
        def has_permission(self, request, view):
            membership = get_membership(request)
            return membership is not None and membership.role in roles

    return HasRole
