from datetime import date, timedelta
from decimal import Decimal
from django.db.models import Sum, Count, Q, F
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiParameter
from config.compliance import STATUTORY_DEFAULTS
from apps.companies.models import CompanyEmployeeProfile, TimeEntry
from apps.companies.access import MANAGERS, OWNERS, get_membership, scope_queryset
from apps.companies.params import parse_date_param
from apps.companies.permissions import IsTenantMember, require_roles
from apps.companies.tenant import get_current_company


def paid_hours(entry):
    """Time between clock-in and clock-out minus unpaid breaks."""
    seconds = (entry.clock_out - entry.clock_in).total_seconds() - entry.break_minutes * 60
    return Decimal(str(max(seconds, 0) / 3600))


def _parse_period(request):
    period = request.query_params.get('period', 'this_month')
    start_str = request.query_params.get('start_date')
    end_str = request.query_params.get('end_date')

    if start_str and end_str:
        return parse_date_param(start_str, 'start_date'), parse_date_param(end_str, 'end_date')

    today = date.today()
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
        clock_in__date__gte=date_from,
        clock_in__date__lte=date_to,
        is_void=False,
    ).select_related('employee__user').order_by('employee', 'clock_in')

    max_daily = STATUTORY_DEFAULTS['ARBZG_MAX_DAILY_HOURS']
    tier2_thresh = STATUTORY_DEFAULTS['BREAK_TIER_2_THRESHOLD_HOURS']
    tier2_min = STATUTORY_DEFAULTS['BREAK_TIER_2_REQUIRED_MINUTES']
    tier1_thresh = STATUTORY_DEFAULTS['BREAK_TIER_1_THRESHOLD_HOURS']
    tier1_min = STATUTORY_DEFAULTS['BREAK_TIER_1_REQUIRED_MINUTES']
    min_rest = STATUTORY_DEFAULTS['ARBZG_MIN_REST_HOURS']

    entries_list = list(entries)
    violations = []
    rest_count = 0
    break_count = 0
    daily_count = 0

    employee_entries = {}
    for e in entries_list:
        employee_entries.setdefault(e.employee_id, []).append(e)

    for emp_id, emp_entries in employee_entries.items():
        employee = emp_entries[0].employee
        for entry in emp_entries:
            if entry.clock_out:
                duration = Decimal(str((entry.clock_out - entry.clock_in).total_seconds() / 3600))
                if duration > max_daily:
                    daily_count += 1
                    violations.append({
                        'employee_id': emp_id,
                        'employee_name': str(employee),
                        'entry_id': entry.id,
                        'date': entry.clock_in.date().isoformat(),
                        'violation': f'Tageshöchstarbeitszeit: {round(float(duration),1)}h > {max_daily}h',
                        'type': 'daily_hours',
                    })
                if duration > tier2_thresh and entry.break_minutes < tier2_min:
                    break_count += 1
                    violations.append({
                        'employee_id': emp_id,
                        'employee_name': str(employee),
                        'entry_id': entry.id,
                        'date': entry.clock_in.date().isoformat(),
                        'violation': f'Pause zu kurz: {entry.break_minutes}min < {tier2_min}min',
                        'type': 'break_deficit',
                    })
                elif duration >= tier1_thresh and entry.break_minutes < tier1_min:
                    break_count += 1
                    violations.append({
                        'employee_id': emp_id,
                        'employee_name': str(employee),
                        'entry_id': entry.id,
                        'date': entry.clock_in.date().isoformat(),
                        'violation': f'Pause zu kurz: {entry.break_minutes}min < {tier1_min}min',
                        'type': 'break_deficit',
                    })

        for i in range(len(emp_entries) - 1):
            prev = emp_entries[i]
            curr = emp_entries[i + 1]
            if prev.clock_out and curr.clock_in:
                rest_hours = Decimal(str((curr.clock_in - prev.clock_out).total_seconds() / 3600))
                if rest_hours < min_rest:
                    rest_count += 1
                    violations.append({
                        'employee_id': emp_id,
                        'employee_name': str(employee),
                        'entry_id': curr.id,
                        'date': curr.clock_in.date().isoformat(),
                        'violation': f'Ruhezeit: {round(float(rest_hours),1)}h < {min_rest}h',
                        'type': 'rest_period',
                    })

    return Response({
        'period': {'from': date_from.isoformat(), 'to': date_to.isoformat()},
        'totals': {
            'total_violations': len(violations),
            'rest_period_violations': rest_count,
            'break_deficit_violations': break_count,
            'daily_hours_violations': daily_count,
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

    limit = STATUTORY_DEFAULTS['MINIJOB_MONTHLY_LIMIT_EUR']
    employees = CompanyEmployeeProfile.objects.filter(
        company=company, contract_type='MINIJOB',
    ).select_related('user')

    results = []
    for emp in employees:
        entries = TimeEntry.objects.filter(
            employee=emp,
            clock_in__date__gte=date_from,
            clock_in__date__lte=date_to,
            clock_out__isnull=False,
            is_void=False,
        )
        hours = Decimal('0')
        for e in entries:
            hours += paid_hours(e)
        gross = (hours * emp.hourly_wage).quantize(Decimal('0.01'))
        progress = float(gross / limit * 100) if limit > 0 else 0

        results.append({
            'employee_id': emp.id,
            'employee_name': str(emp),
            'hourly_wage': str(emp.hourly_wage),
            'hours_this_month': round(float(hours), 1),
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
    ],
    responses={200: None},
)
@api_view(['GET'])
@permission_classes([IsAuthenticated, IsTenantMember, require_roles(OWNERS)])
def timesheet_export(request):
    company = get_current_company(request)
    if not company:
        return Response([])

    date_from, date_to = _parse_period(request)
    entries = TimeEntry.objects.filter(
        employee__company=company,
        clock_in__date__gte=date_from,
        clock_in__date__lte=date_to,
        clock_out__isnull=False,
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
                'overtime_hours': Decimal('0'),
                'entries': [],
            }
        hours = paid_hours(entry)
        per_employee[eid]['total_hours'] += hours
        per_employee[eid]['total_break_minutes'] += entry.break_minutes
        per_employee[eid]['entries'].append({
            'date': entry.clock_in.date().isoformat(),
            'clock_in': entry.clock_in.isoformat(),
            'clock_out': entry.clock_out.isoformat(),
            'hours': round(float(hours), 2),
            'break_minutes': entry.break_minutes,
        })

    for row in per_employee.values():
        paid = (row['total_hours'] * Decimal(row['hourly_wage'])).quantize(Decimal('0.01'))
        row['gross_wages_eur'] = str(paid)
        row['total_hours'] = round(float(row['total_hours']), 2)

    return Response({
        'period': {'from': date_from.isoformat(), 'to': date_to.isoformat()},
        'employees': list(per_employee.values()),
    })