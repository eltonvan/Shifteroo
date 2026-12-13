from rest_framework.exceptions import PermissionDenied

from .access import get_membership


def get_current_company(request, required=False):
    membership = get_membership(request)
    if membership:
        return membership.company
    if required:
        raise PermissionDenied('No company associated with this account.')
    return None
