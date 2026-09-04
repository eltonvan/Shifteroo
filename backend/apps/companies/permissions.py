from rest_framework import permissions


class IsCompanyMember(permissions.BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if getattr(request.user, 'is_superuser', False):
            return True
        if getattr(request.user, 'is_staff', False):
            return True
        return getattr(request.user, 'company_employeeprofile', None) is not None

    def has_object_permission(self, request, view, obj):
        if getattr(request.user, 'is_superuser', False):
            return True
        if getattr(request.user, 'is_staff', False):
            return True
        if hasattr(obj, 'company'):
            company = obj.company
        elif hasattr(obj, 'employee') and hasattr(obj.employee, 'company'):
            company = obj.employee.company
        elif hasattr(obj, 'assigned_to') and obj.assigned_to is not None:
            company = obj.assigned_to.company
        elif hasattr(obj, 'location') and hasattr(obj.location, 'company'):
            company = obj.location.company
        elif hasattr(obj, 'template') and hasattr(obj.template, 'company'):
            company = obj.template.company
        else:
            return False
        user_profile = getattr(request.user, 'company_employeeprofile', None)
        return user_profile is not None and user_profile.company_id == company.id
