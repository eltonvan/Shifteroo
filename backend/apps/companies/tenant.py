from rest_framework.exceptions import PermissionDenied, ValidationError
from .models import Company


def get_current_company(request, required=False):
    user = getattr(request, 'user', None)

    if not user or not user.is_authenticated:
        if required:
            raise PermissionDenied('Authentication required.')
        return None

    if getattr(user, 'is_superuser', False):
        company_id = (
            request.headers.get('X-Company-ID')
            or request.query_params.get('company_id')
        )
        if company_id:
            company = Company.objects.filter(id=company_id).first()
            if not company:
                raise ValidationError({'company': 'Invalid company_id for superuser masquerade.'})
            return company
        if required:
            fallback = Company.objects.first()
            if not fallback:
                raise PermissionDenied('No companies exist in the system.')
            return fallback
        return None

    profile = getattr(user, 'company_employeeprofile', None)
    company = profile.company if profile else None
    if not company and required:
        raise PermissionDenied('No company associated with this account.')
    return company