from rest_framework import permissions

from .access import get_membership


class IsTenantMember(permissions.BasePermission):
    message = 'No company associated with this account.'

    def has_permission(self, request, view):
        membership = get_membership(request)
        if membership is None:
            return False
        if membership.must_change_password:
            self.message = 'Password change required.'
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


def require_roles(roles):
    """Permission class for function views."""

    class HasRole(permissions.BasePermission):
        def has_permission(self, request, view):
            membership = get_membership(request)
            return membership is not None and membership.role in roles

    return HasRole
