"""Everything a company has stored, for its own records or for moving to another provider."""
import csv
import io
import json
import zipfile
from datetime import datetime
from decimal import Decimal

from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated

from apps.companies.access import OWNERS, get_membership
from apps.companies.models import (
    AuditLog, CompanyEmployeeProfile, KioskPunch, Location, Shift, TimeEntry, TimeEntryCorrection,
)
from apps.companies.permissions import IsTenantMember, require_roles
from apps.tasks.models import Task, TaskAssignment, TaskAssignmentItem, TaskTemplate, TaskTemplateItem

README = """Vollständiger Datenexport aus Shifteroo

daten.json   alle Daten in einer Datei, unverändert
*.csv        dieselben Daten als Tabellen (UTF-8, Trennzeichen Semikolon)

Zeitangaben folgen ISO 8601. Die Spalten mit "_id" verbinden die Tabellen miteinander.
In den CSV-Dateien steht vor Texten, die mit = + - oder @ beginnen, ein Apostroph, damit
Tabellenprogramme sie nicht als Formel ausführen.

Nicht enthalten: Prüfwerte von Passwörtern und PINs, Anmelde- und Geräte-Token, NFC-Token.
"""

# Table name -> (query, columns). Secrets (PIN hashes, tokens) are deliberately not listed.
def _tables(company):
    employees = {'employee__company': company}
    return {
        'betrieb': (type(company).objects.filter(pk=company.pk), ['id', 'name', 'address', 'tax_id', 'created_at']),
        'standorte': (Location.objects.filter(company=company),
                      ['id', 'name', 'address', 'coordinates', 'geofence_radius', 'created_at']),
        'mitarbeiter': (CompanyEmployeeProfile.objects.filter(company=company), [
            'id', 'user_id', 'user__username', 'user__first_name', 'user__last_name', 'user__email', 'user__is_active',
            'location_id', 'role', 'contract_type', 'max_hours_per_week', 'hourly_wage', 'minijob_monthly_cap',
            'created_at']),
        'schichten': (Shift.objects.filter(**employees), [
            'id', 'employee_id', 'location_id', 'start_time', 'end_time', 'break_minutes', 'status', 'created_at']),
        'zeiteintraege': (TimeEntry.objects.filter(**employees), [
            'id', 'employee_id', 'shift_id', 'clock_in', 'clock_out', 'break_minutes', 'status', 'is_void',
            'approved_by_id', 'created_at', 'updated_at']),
        'korrekturen': (TimeEntryCorrection.objects.filter(time_entry__employee__company=company), [
            'id', 'time_entry_id', 'corrected_by_id', 'corrected_at', 'reason', 'changes']),
        'protokoll': (AuditLog.objects.filter(time_entry__employee__company=company), [
            'id', 'time_entry_id', 'changed_by_id', 'action', 'payload', 'timestamp']),
        'tablet_stempelungen': (KioskPunch.objects.filter(company=company), [
            'id', 'employee_id', 'location_id', 'action', 'punched_at', 'break_minutes', 'received_at', 'status',
            'message', 'time_entry_id', 'resolved']),
        'aufgaben': (Task.objects.filter(assigned_to__company=company), [
            'id', 'assigned_to_id', 'title', 'description', 'frequency', 'status', 'created_by_id', 'created_at']),
        'aufgabenlisten': (TaskTemplate.objects.filter(company=company), ['id', 'name', 'created_by_id', 'created_at']),
        'aufgabenlisten_punkte': (TaskTemplateItem.objects.filter(template__company=company),
                                  ['id', 'template_id', 'order', 'description']),
        'aufgabenzuweisungen': (TaskAssignment.objects.filter(employee__company=company), [
            'id', 'employee_id', 'template_id', 'time_entry_id', 'assigned_by_id', 'assigned_at', 'is_completed',
            'completed_at']),
        'aufgabenzuweisungen_punkte': (TaskAssignmentItem.objects.filter(assignment__employee__company=company), [
            'id', 'assignment_id', 'description', 'is_completed', 'completed_at']),
    }


def _plain(value):
    if isinstance(value, datetime):
        return timezone.localtime(value).isoformat()
    if isinstance(value, Decimal):
        return str(value)
    return value


def _cell(value):
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, str) and value[:1] in ('=', '+', '-', '@', '\t', '\r'):
        return "'" + value
    return '' if value is None else value


def build_export(company) -> bytes:
    data = {
        name: [{column.replace('user__', ''): _plain(row[column]) for column in columns}
               for row in query.order_by('pk').values(*columns)]
        for name, (query, columns) in _tables(company).items()
    }
    columns = {name: [c.replace('user__', '') for c in cols] for name, (_, cols) in _tables(company).items()}
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as archive:
        archive.writestr('LIESMICH.txt', README)
        archive.writestr('daten.json', json.dumps(data, ensure_ascii=False, indent=1))
        for name, rows in data.items():
            text = io.StringIO()
            writer = csv.writer(text, delimiter=';')
            writer.writerow(columns[name])
            writer.writerows([_cell(row[c]) for c in columns[name]] for row in rows)
            # The byte order mark makes Excel read the umlauts correctly.
            archive.writestr(f'{name}.csv', '\ufeff' + text.getvalue())
    return buffer.getvalue()


@extend_schema(responses={(200, 'application/zip'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsAuthenticated, IsTenantMember, require_roles(OWNERS)])
def full_export(request):
    response = HttpResponse(build_export(get_membership(request).company), content_type='application/zip')
    response['Content-Disposition'] = f'attachment; filename="shifteroo-export-{timezone.localdate()}.zip"'
    response['Cache-Control'] = 'no-store'
    return response
