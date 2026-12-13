"""Who is asking, for which company, and which rows that lets them reach.

The single source of truth for tenant isolation: viewsets and related
serializer fields both filter through `scope_queryset`.
"""
from dataclasses import dataclass

from rest_framework.exceptions import ValidationError

from .models import Company, CompanyEmployeeProfile

OWNER = 'OWNER'
SUPERVISOR = 'SUPERVISOR'
EMPLOYEE = 'EMPLOYEE'

OWNERS = frozenset({OWNER})
MANAGERS = frozenset({OWNER, SUPERVISOR})
ALL_ROLES = frozenset({OWNER, SUPERVISOR, EMPLOYEE})

# model label -> (path to company, path to location; None = company-wide)
TENANT_PATHS = {
    'companies.location': ('company', 'pk'),
    'companies.companyemployeeprofile': ('company', 'location'),
    'companies.shift': ('employee__company', 'location'),
    'companies.timeentry': ('employee__company', 'employee__location'),
    'companies.timeentrycorrection': ('time_entry__employee__company', 'time_entry__employee__location'),
    'companies.auditlog': ('time_entry__employee__company', 'time_entry__employee__location'),
    'companies.devicepairingcode': ('company', 'location'),
    'companies.kioskdevice': ('company', 'location'),
    'companies.kioskpunch': ('company', 'location'),
    'tasks.task': ('assigned_to__company', 'assigned_to__location'),
    'tasks.tasktemplate': ('company', None),
    'tasks.tasktemplateitem': ('template__company', None),
    'tasks.taskassignment': ('employee__company', 'employee__location'),
    'tasks.taskassignmentitem': ('assignment__employee__company', 'assignment__employee__location'),
    'tasks.timesheetentry': ('employee__company', 'employee__location'),
    'tasks.timecard': ('employee__company', 'employee__location'),
}


@dataclass
class Membership:
    user: object
    company: Company
    role: str
    profile: CompanyEmployeeProfile = None  # None for a superuser acting on a company

    @property
    def location(self):
        return self.profile.location if self.profile else None

    @property
    def is_owner(self):
        return self.role == OWNER

    @property
    def is_supervisor(self):
        return self.role == SUPERVISOR

    @property
    def is_employee(self):
        return self.role == EMPLOYEE

    @property
    def must_change_password(self):
        return bool(self.profile and self.profile.must_change_password)


def _resolve(request):
    user = getattr(request, 'user', None)
    if not user or not user.is_authenticated or not getattr(user, 'is_active', True):
        return None

    # Platform superusers act as owner of a company they name explicitly.
    # `is_staff` alone grants nothing in the API.
    if getattr(user, 'is_superuser', False):
        company_id = request.headers.get('X-Company-ID') or request.query_params.get('company_id')
        if company_id:
            company = Company.objects.filter(id=company_id).first() if str(company_id).isdigit() else None
            if not company:
                raise ValidationError({'company': 'Invalid company_id for superuser masquerade.'})
            return Membership(user=user, company=company, role=OWNER)

    profile = getattr(user, 'company_employeeprofile', None)
    if not profile:
        return None
    return Membership(user=user, company=profile.company, role=profile.role, profile=profile)


def get_membership(request):
    """Membership of the requester, or None. Cached per request."""
    cached = getattr(request, '_membership_cache', None)
    user_pk = getattr(getattr(request, 'user', None), 'pk', None)
    if cached is None or cached[0] != user_pk:
        cached = (user_pk, _resolve(request))
        request._membership_cache = cached
    return cached[1]


def scope_queryset(queryset, membership):
    """Rows of `queryset` this membership may touch. Unknown models yield nothing."""
    paths = TENANT_PATHS.get(queryset.model._meta.label_lower)
    if membership is None or paths is None:
        return queryset.none()
    company_path, location_path = paths
    queryset = queryset.filter(**{company_path: membership.company})
    if membership.is_supervisor and location_path:
        value = membership.location.pk if location_path == 'pk' else membership.location
        queryset = queryset.filter(**{location_path: value})
    return queryset
