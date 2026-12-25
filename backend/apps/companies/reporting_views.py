from collections import Counter, defaultdict
from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiParameter
from apps.companies.models import CompanyEmployeeProfile, TimeEntry
from apps.companies.access import MANAGERS, OWNERS, get_membership, scope_queryset
from apps.companies.params import check_range, parse_date_param
from apps.companies.rules import LOOK_BACK, find_violations
from apps.companies.permissions import IsTenantMember, require_roles
from apps.companies.tenant import get_current_company


def paid_hours(entry):
    """Time between clock-in and clock-out minus unpaid breaks."""
    seconds = Decimal(int((entry.clock_out - entry.clock_in).total_seconds())) - entry.break_minutes * 60
    return max(seconds, Decimal(0)) / 3600


def _parse_period(request):
    period = request.query_params.get('period', 'this_month')
    start_str = request.query_params.get('start_date')
    end_str = request.query_params.get('end_date')

    if start_str and end_str:
        return check_range(parse_date_param(start_str, 'start_date'), parse_date_param(end_str, 'end_date'))

    today = timezone.localdate()
    if period == 'this_week':
        monday = today - timedelta(days=today.weekday())
        return monday, monday + timedelta(days=6)
    elif period == 'last_week':
        last_monday = today - timedelta(days=today.weekday() + 7)
        return last_monday, last_monday + timedelta(days=6)
    elif period == 'last_month':
        first = (today.replace(day=1) - timedelta(days=1)).replace(day=1)
        last = today.replace(day=1) - timedelta(days=1)
        return first, last
    else:  # this_month
        first = today.replace(day=1)
        return first, (first + timedelta(days=32)).replace(day=1) - timedelta(days=1)


@extend_schema(
    parameters=[
        OpenApiParameter('period', str, OpenApiParameter.QUERY, description='this_week, last_week, this_month, last_month'),
        OpenApiParameter('start_date', str, OpenApiParameter.QUERY, description='YYYY-MM-DD'),
        OpenApiParameter('end_date', str, OpenApiParameter.QUERY, description='YYYY-MM-DD'),
    ],
    responses={200: None},
)
@api_view(['GET'])
@permission_classes([IsAuthenticated, IsTenantMember, require_roles(MANAGERS)])
def compliance_violations(request):
    company = get_current_company(request)
    if not company:
        return Response([])

    date_from, date_to = _parse_period(request)
    entries = scope_queryset(TimeEntry.objects.all(), get_membership(request)).filter(
        clock_in__date__gte=date_from - LOOK_BACK,
        clock_in__date__lte=date_to,
        is_void=False,
    ).select_related('employee__user').order_by('employee', 'clock_in')

    violations = find_violations(entries, since=date_from)
    count = Counter(v['type'] for v in violations)

    return Response({
        'period': {'from': date_from.isoformat(), 'to': date_to.isoformat()},
        'totals': {
            'total_violations': len(violations),
            'rest_period_violations': count['rest_period'],
            'break_deficit_violations': count['break_deficit'],
            'daily_hours_violations': count['daily_hours'],
        },
        'violations': violations,
    })


@extend_schema(
    parameters=[
        OpenApiParameter('period', str, OpenApiParameter.QUERY, description='this_month, last_month'),
    ],
    responses={200: None},
)
@api_view(['GET'])
@permission_classes([IsAuthenticated, IsTenantMember, require_roles(OWNERS)])
def minijob_status(request):
    company = get_current_company(request)
    if not company:
        return Response([])

    _, date_to = _parse_period(request)
    date_from = date_to.replace(day=1)

    employees = list(CompanyEmployeeProfile.objects.filter(
        company=company, contract_type='MINIJOB',
    ).select_related('user'))
    hours = defaultdict(Decimal)
    for entry in TimeEntry.objects.filter(
        employee__in=employees,
        clock_in__date__gte=date_from,
        clock_in__date__lte=date_to,
        clock_out__isnull=False,
        is_void=False,
    ):
        hours[entry.employee_id] += paid_hours(entry)

    results = []
    for emp in employees:
        worked = hours[emp.id]
        limit = emp.minijob_cap(date_to)
        gross = (worked * emp.hourly_wage).quantize(Decimal('0.01'))
        progress = float(gross / limit * 100) if limit > 0 else 0

        results.append({
            'employee_id': emp.id,
            'employee_name': str(emp),
            'hourly_wage': str(emp.hourly_wage),
            'hours_this_month': round(float(worked), 1),
            'gross_earnings_eur': str(gross),
            'monthly_limit_eur': str(limit),
            'progress_percent': round(progress, 1),
            'warning': gross >= limit * Decimal('0.85'),
            'exceeded': gross > limit,
        })

    return Response(results)


@extend_schema(
    parameters=[
        OpenApiParameter('period', str, OpenApiParameter.QUERY, description='this_week, last_week, this_month, last_month'),
        OpenApiParameter('start_date', str, OpenApiParameter.QUERY, description='YYYY-MM-DD'),
        OpenApiParameter('end_date', str, OpenApiParameter.QUERY, description='YYYY-MM-DD'),
        OpenApiParameter('include_open', bool, OpenApiParameter.QUERY,
                         description='Also count finished entries nobody has approved yet.'),
    ],
    responses={200: None},
)
@api_view(['GET'])
@permission_classes([IsAuthenticated, IsTenantMember, require_roles(OWNERS)])
def timesheet_export(request):
    """Hours and gross pay per person. Only approved time is paid; the rest is counted separately,
    so that nobody overlooks it."""
    company = get_current_company(request)
    if not company:
        return Response([])

    date_from, date_to = _parse_period(request)
    include_open = request.query_params.get('include_open') in ('1', 'true')
    entries = TimeEntry.objects.filter(
        employee__company=company,
        clock_in__date__gte=date_from,
        clock_in__date__lte=date_to,
        is_void=False,
    ).select_related('employee__user').order_by('employee', 'clock_in')

    per_employee = {}
    for entry in entries:
        eid = entry.employee_id
        if eid not in per_employee:
            per_employee[eid] = {
                'employee_id': eid,
                'employee_name': str(entry.employee),
                'hourly_wage': str(entry.employee.hourly_wage),
                'total_hours': Decimal('0'),
                'total_break_minutes': 0,
                'unapproved_entries': 0,
                'entries': [],
            }
        if entry.status != 'APPROVED':
            per_employee[eid]['unapproved_entries'] += 1
        if not entry.clock_out or (entry.status != 'APPROVED' and not include_open):
            continue
        hours = paid_hours(entry)
        per_employee[eid]['total_hours'] += hours
        per_employee[eid]['total_break_minutes'] += entry.break_minutes
        per_employee[eid]['entries'].append({
            'date': timezone.localdate(entry.clock_in).isoformat(),
            'clock_in': entry.clock_in.isoformat(),
            'clock_out': entry.clock_out.isoformat(),
            'hours': round(float(hours), 2),
            'break_minutes': entry.break_minutes,
            'status': entry.status,
        })

    for row in per_employee.values():
        paid = (row['total_hours'] * Decimal(row['hourly_wage'])).quantize(Decimal('0.01'))
        row['gross_wages_eur'] = str(paid)
        row['total_hours'] = round(float(row['total_hours']), 2)

    return Response({
        'period': {'from': date_from.isoformat(), 'to': date_to.isoformat()},
        'include_open': include_open,
        'unapproved_entries': sum(row['unapproved_entries'] for row in per_employee.values()),
        'employees': list(per_employee.values()),
    })