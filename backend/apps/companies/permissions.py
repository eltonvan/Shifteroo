from rest_framework import permissions


class IsCompanyMember(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated

    def has_object_permission(self, request, view, obj):
        if hasattr(obj, 'company'):
            company = obj.company
        elif hasattr(obj, 'employee') and hasattr(obj.employee, 'company'):
            company = obj.employee.company
        elif hasattr(obj, 'location') and hasattr(obj.location, 'company'):
            company = obj.location.company
        else:
            return False
        user_profile = getattr(request.user, 'company_employeeprofile', None)
        return user_profile is not None and user_profile.company_id == company.id
