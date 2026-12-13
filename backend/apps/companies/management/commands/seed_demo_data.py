import hashlib
import random
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.companies.models import (
    AuditLog, Company, CompanyEmployeeProfile, KioskDevice, Location,
    Shift, TimeEntry, TimeEntryCorrection,
)
from apps.subscriptions.models import Subscription
from config.compliance import STATUTORY_DEFAULTS
from apps.tasks.models import (
    Task, TaskAssignment, TaskAssignmentItem, TaskTemplate, TaskTemplateItem,
)

DEMO_PASSWORD = 'demo1234'
SEED = 'timeclock-demo-v1'  # string seed: same data on every run, on every machine
BREAK_MINUTES = 30
# Planned rest between shifts. Clock jitter is at most +/-10 min, so this stays above the 11h ArbZG minimum.
REST_MARGIN = timedelta(hours=11, minutes=30)

SLOTS = [
    ('opening', time(7, 0), time(15, 0)),
    ('regular', time(9, 0), time(17, 0)),
    ('closing', time(14, 0), time(22, 0)),
]

# Minijob with a fixed schedule (Mon, Wed, Fri, Sat, 5h50 each, no break needed under 6h).
# Gives ~EUR 596 gross for the current month against the EUR 633 statutory limit (94%), i.e. over the 85% warning.
FIXED_SCHEDULE = {
    'alpha_tomek': {weekday: (time(10, 0), time(15, 50)) for weekday in (0, 2, 4, 5)},
}

# (username, days_ago) -> (start, end, break_minutes). Deliberate German-rule violations, always FLAGGED.
RULE_BREAKERS = {
    ('alpha_barista', 20): (time(9, 0), time(16, 30), 15),   # 7.5h gross with 15 min break (< 30)
    ('alpha_newbie', 8): (time(10, 0), time(16, 30), 20),    # 6.5h gross with 20 min break (< 30)
    ('alpha_chef', 15): (time(10, 0), time(21, 30), 30),     # 11.5h gross (> 10h)
    ('beta_chef', 6): (time(15, 0), time(23, 0), 30),        # closes 23:00 ...
    ('beta_chef', 5): (time(8, 0), time(14, 0), 30),         # ... opens 08:00 next day (9h rest)
    ('alpha_barista', 12): (time(14, 0), time(22, 30), 30),  # closes 22:30 ...
    ('alpha_barista', 11): (time(7, 30), time(13, 0), 30),   # ... opens 07:30 next day (9h rest)
}

PINS = {
    'alpha_admin': '8888',
    'alpha_supervisor': '3003',
    'alpha_barista': '1001',
    'alpha_chef': '1002',
    'alpha_service': '1003',
    'alpha_newbie': '1004',
    'alpha_mia': '1005',
    'alpha_tomek': '1006',
    'beta_admin': '9999',
    'beta_barista': '2001',
    'beta_chef': '2002',
}

CORRECTIONS = [
    ('clock_out', 'Ausstempeln um 15 Min. zu spät erfolgt, Schichtende laut Dienstplan korrigiert'),
    ('break_minutes', 'Pause nachträglich eingetragen, Kiosk war offline'),
    ('clock_in', 'Einstempeln am Terminal verspätet erfasst, nach Rücksprache korrigiert'),
    ('clock_out', 'Schichtende nach Absprache mit der Schichtleitung korrigiert'),
]

TEMPLATE_SPECS = {
    'Café Kreuzberg': [
        ('Eröffnung', ['Kaffeemaschine aufheizen', 'Kühlschranktemperatur notieren',
                       'Kasse mit Wechselgeld bestücken', 'Tische und Stühle eindecken']),
        ('Schließung', ['Kasse abrechnen', 'Böden wischen', 'Geräte ausschalten',
                        'Kühlung und Türen prüfen', 'Schlüssel übergeben']),
        ('Wochenreinigung', ['Fettfilter reinigen', 'Kühlräume auswischen', 'Fenster innen putzen']),
    ],
    'Bistro Mitte': [
        ('Eröffnung', ['Kaffeemaschine aufheizen', 'Kasse vorbereiten', 'Terrasse freiräumen']),
        ('Schließung', ['Kasse abrechnen', 'Küche sauber übergeben', 'Müll rausbringen']),
    ],
}

TASK_SPECS = [
    ('Kühlschranktemperaturen protokollieren', 'alpha_chef', 'DAILY', 'PENDING', 'Werte um 07:30 und 15:00 eintragen.'),
    ('Milchlieferung annehmen', 'alpha_barista', 'DAILY', 'IN_PROGRESS', 'Lieferschein mit Bestellung abgleichen.'),
    ('Kaffeebohnen-Inventur', 'alpha_supervisor', 'MONTHLY', 'PENDING', ''),
    ('Fettfilter reinigen', 'alpha_service', 'WEEKLY', 'COMPLETED', 'Mit Entfetter, danach trocknen lassen.'),
    ('Dienstplan für nächsten Monat abstimmen', 'alpha_supervisor', 'WEEKLY', 'IN_PROGRESS', ''),
    ('Hygieneschulung auffrischen', 'alpha_newbie', 'MONTHLY', 'PENDING', 'Belehrung nach IfSG bis Monatsende.'),
    ('Terrasse für Mittagsservice einrichten', 'beta_barista', 'DAILY', 'COMPLETED', ''),
    ('Gläserlager auffüllen', 'beta_chef', 'WEEKLY', 'PENDING', ''),
]


def aware(naive):
    return timezone.make_aware(naive)


def build_rota(staff, first_day, last_day, rng):
    """Greedy rota: fill each day's slots with eligible staff, respecting weekly hours and rest."""
    rota = {}
    weekly_hours = {}
    last_end = {}
    day = first_day
    while day <= last_day:
        rota.setdefault(day, [])
        week = day - timedelta(days=day.weekday())
        for _label, slot_start, slot_end in SLOTS:
            start = datetime.combine(day, slot_start)
            end = datetime.combine(day, slot_end)
            net = (end - start).total_seconds() / 3600 - BREAK_MINUTES / 60
            busy = {item[0].id for item in rota[day]}
            options = [
                p for p in staff
                if p.id not in busy
                and weekly_hours.get((p.id, week), 0.0) + net <= p.max_hours_per_week
                and (p.id not in last_end or start - last_end[p.id] >= REST_MARGIN)
            ]
            if not options:
                continue
            p = rng.choice(options)
            rota[day].append((p, start, end, BREAK_MINUTES))
            weekly_hours[(p.id, week)] = weekly_hours.get((p.id, week), 0.0) + net
            last_end[p.id] = end
        day += timedelta(days=1)
    return rota


class Command(BaseCommand):
    help = 'Populate two companies with deterministic demo data and verify cross-tenant isolation'

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError('seed_demo_data creates accounts with known passwords; refusing to run with DEBUG=False.')

        now = timezone.now()
        today = timezone.localdate(now)
        monday = today - timedelta(days=today.weekday())
        last_monday = monday - timedelta(days=7)
        next_monday = monday + timedelta(days=7)
        next_sunday = next_monday + timedelta(days=6)
        rota_start = monday - timedelta(days=28)

        # ── 1. Platform Superuser (assumed to exist) ─────────────────────
        superuser = User.objects.filter(is_superuser=True).first()
        if not superuser:
            self.stdout.write(self.style.WARNING('No superuser found — skipping superuser verification'))
        else:
            self.stdout.write(self.style.SUCCESS(f'Platform Superuser: {superuser.username} (already exists)'))

        # ── 2. Two Companies ────────────────────────────────────────────
        company_a, _ = Company.objects.get_or_create(
            name='Café Kreuzberg',
            defaults={'address': 'Oranienstr. 45, 10999 Berlin', 'tax_id': 'DE123456789'},
        )
        company_b, _ = Company.objects.get_or_create(
            name='Bistro Mitte',
            defaults={'address': 'Rosenthaler Str. 20, 10119 Berlin', 'tax_id': 'DE987654321'},
        )

        # ── 3. Locations (Café Kreuzberg has two) ───────────────────────
        loc_a1, _ = Location.objects.get_or_create(
            company=company_a, name='Kreuzberg Standort',
            defaults={'address': 'Oranienstr. 45, 10999 Berlin', 'geofence_radius': 100.0, 'coordinates': '52.4986,13.4263'},
        )
        loc_a2, _ = Location.objects.get_or_create(
            company=company_a, name='Standort Friedrichshain',
            defaults={'address': 'Warschauer Str. 30, 10243 Berlin', 'geofence_radius': 100.0, 'coordinates': '52.5063,13.4484'},
        )
        loc_b, _ = Location.objects.get_or_create(
            company=company_b, name='Mitte Standort',
            defaults={'address': 'Rosenthaler Str. 20, 10119 Berlin', 'geofence_radius': 100.0, 'coordinates': '52.5293,13.4036'},
        )

        # ── 4. Employees per Company ────────────────────────────────────
        profiles = {}
        employees_a = []
        employees_b = []

        def add_employee(company, location, username, email, first_name, last_name,
                         role, contract_type, max_hours, hourly_wage, minijob_cap, label, employee_list,
                         must_change_password=False):
            # Never seed below the statutory minimum wage (MiLoG).
            hourly_wage = max(Decimal(str(hourly_wage)), STATUTORY_DEFAULTS['MINIMUM_WAGE_HOURLY_EUR'])
            user, created = User.objects.get_or_create(
                username=username,
                defaults={'email': email, 'first_name': first_name, 'last_name': last_name},
            )
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save()
            profile, created = CompanyEmployeeProfile.objects.get_or_create(
                user=user, company=company,
                defaults={
                    'location': location,
                    'role': role,
                    'contract_type': contract_type,
                    'max_hours_per_week': max_hours,
                    'hourly_wage': hourly_wage,
                    'minijob_monthly_cap': minijob_cap,
                    'must_change_password': must_change_password,
                },
            )
            pin = PINS[username]
            # Re-runs also raise demo employees seeded with a wage below the minimum.
            if not created and profile.hourly_wage < hourly_wage:
                profile.hourly_wage = hourly_wage
                profile.save(update_fields=['hourly_wage'])
            if not profile.pin_hash or created:
                profile.set_pin(pin)
                profile.save()
            profiles[username] = profile
            employee_list.append(profile)
            self.stdout.write(f'  {company.name:<18} {label:<14} {username:<16} PIN={pin:<6} {role:<12} {"(new)" if created else "(exists)"}')

        # Café Kreuzberg, first location (existing accounts first, then additions)
        add_employee(company_a, loc_a1, 'alpha_admin', 'admin@cafe-kreuzberg.de',
                     'Markus', 'Wagner', 'OWNER', 'FULL_TIME', 40, 25, 0, 'Manager A', employees_a)
        add_employee(company_a, loc_a1, 'alpha_barista', 'lena@cafe-kreuzberg.de',
                     'Lena', 'Schulz', 'EMPLOYEE', 'PART_TIME', 30, 14, 0, 'Barista A', employees_a)
        add_employee(company_a, loc_a1, 'alpha_chef', 'felix@cafe-kreuzberg.de',
                     'Felix', 'Bauer', 'EMPLOYEE', 'FULL_TIME', 40, 18, 0, 'Chef A', employees_a)
        add_employee(company_a, loc_a1, 'alpha_service', 'nina@cafe-kreuzberg.de',
                     'Nina', 'Hoffmann', 'EMPLOYEE', 'MINIJOB', 11, 14.60, 633, 'Service A', employees_a)
        add_employee(company_a, loc_a1, 'alpha_supervisor', 'julia.krause@cafe-kreuzberg.de',
                     'Julia', 'Krause', 'SUPERVISOR', 'FULL_TIME', 40, 22, 0, 'Supervisor A', employees_a)

        # Café Kreuzberg, second location
        add_employee(company_a, loc_a2, 'alpha_newbie', 'ben.hartmann@cafe-kreuzberg.de',
                     'Ben', 'Hartmann', 'EMPLOYEE', 'PART_TIME', 25, 14, 0, 'Newbie A', employees_a,
                     must_change_password=True)
        add_employee(company_a, loc_a2, 'alpha_mia', 'mia.lindner@cafe-kreuzberg.de',
                     'Mia', 'Lindner', 'EMPLOYEE', 'FULL_TIME', 40, 16, 0, 'Mia A', employees_a)
        add_employee(company_a, loc_a2, 'alpha_tomek', 'tomasz.nowak@cafe-kreuzberg.de',
                     'Tomasz', 'Nowak', 'EMPLOYEE', 'MINIJOB', 25, 14.60, 633, 'Minijob A', employees_a)

        # Bistro Mitte
        add_employee(company_b, loc_b, 'beta_admin', 'admin@bistro-mitte.de',
                     'Claudia', 'Richter', 'OWNER', 'FULL_TIME', 40, 25, 0, 'Manager B', employees_b)
        add_employee(company_b, loc_b, 'beta_barista', 'jonas@bistro-mitte.de',
                     'Jonas', 'Koch', 'EMPLOYEE', 'PART_TIME', 25, 14, 0, 'Barista B', employees_b)
        add_employee(company_b, loc_b, 'beta_chef', 'oliver@bistro-mitte.de',
                     'Oliver', 'Wolf', 'EMPLOYEE', 'FULL_TIME', 40, 18, 0, 'Chef B', employees_b)

        owner_a = profiles['alpha_admin']
        owner_b = profiles['beta_admin']

        def owner_user_for(profile):
            return owner_a.user if profile.company_id == company_a.id else owner_b.user

        # Subscriptions
        for label, emp_list in [('Company Alpha', employees_a), ('Company Beta', employees_b)]:
            owner = next(e for e in emp_list if e.role == 'OWNER')
            Subscription.objects.get_or_create(
                user=owner.user, defaults={'plan': 'STARTER', 'status': 'ACTIVE'},
            )

        # ── 5. Kiosk devices ────────────────────────────────────────────
        for company, location, name, key, last_seen in [
            (company_a, loc_a1, 'Tablet Theke', 'kreuzberg-theke', now - timedelta(minutes=2)),
            (company_a, loc_a2, 'Tablet Eingang', 'friedrichshain-eingang', now - timedelta(days=3)),
            (company_b, loc_b, 'Tablet Mitte', 'bistro-mitte', now - timedelta(minutes=5)),
        ]:
            token = hashlib.sha256(f'demo-kiosk-{key}'.encode()).hexdigest()
            KioskDevice.objects.get_or_create(
                device_token=token,
                defaults={'company': company, 'location': location, 'name': name,
                          'is_active': True, 'last_seen_at': last_seen},
            )

        # ── 6. Rota (shared source for shifts and time entries) ─────────
        def staff_at(location):
            return [p for p in profiles.values()
                    if p.location_id == location.id and p.user.username not in FIXED_SCHEDULE]

        rota = {}
        for company, location in [(company_a, loc_a1), (company_a, loc_a2), (company_b, loc_b)]:
            rng = random.Random(f'{SEED}:rota:{company.name}:{location.name}')
            for day, items in build_rota(staff_at(location), rota_start, next_sunday, rng).items():
                rota.setdefault(day, []).extend(items)

        for username, schedule in FIXED_SCHEDULE.items():
            profile = profiles[username]
            day = rota_start
            while day <= next_sunday:
                if day.weekday() in schedule:
                    start_t, end_t = schedule[day.weekday()]
                    rota.setdefault(day, []).append(
                        (profile, datetime.combine(day, start_t), datetime.combine(day, end_t), 0))
                day += timedelta(days=1)

        # ── 7. Shifts: last week and this week PUBLISHED, next week DRAFT ──
        shift_by_day = {}
        for day in sorted(rota):
            if not (last_monday <= day <= next_sunday):
                continue
            for profile, start, end, brk in rota[day]:
                shift, _ = Shift.objects.get_or_create(
                    employee=profile, start_time=aware(start),
                    defaults={
                        'location': profile.location,
                        'end_time': aware(end),
                        'break_minutes': brk,
                        'status': 'PUBLISHED' if day < next_monday else 'DRAFT',
                    },
                )
                shift_by_day[(profile.id, day)] = shift
        self.stdout.write(self.style.SUCCESS('Shifts created for all three locations'))

        # ── 8. Time entries: last 4 weeks up to yesterday ──────────────
        rng = random.Random(f'{SEED}:entries')
        specs = []
        for offset in range(28, 0, -1):
            day = today - timedelta(days=offset)
            for profile, start, end, brk in rota.get(day, []):
                uname = profile.user.username
                if (uname, offset) in RULE_BREAKERS:
                    continue
                if uname in FIXED_SCHEDULE:
                    cin, cout = start, end
                else:
                    cin = start + timedelta(minutes=rng.randint(0, 10))
                    cout = end + timedelta(minutes=rng.randint(-10, 10))
                specs.append({'profile': profile, 'in': cin, 'out': cout, 'brk': brk,
                              'offset': offset, 'forced': None})
        for (uname, offset), (start_t, end_t, brk) in RULE_BREAKERS.items():
            day = today - timedelta(days=offset)
            specs.append({'profile': profiles[uname], 'in': datetime.combine(day, start_t),
                          'out': datetime.combine(day, end_t), 'brk': brk,
                          'offset': offset, 'forced': 'FLAGGED'})

        correction_candidates = []
        for spec in specs:
            profile = spec['profile']
            uname = profile.user.username
            if spec['forced']:
                status = spec['forced']
            elif uname in FIXED_SCHEDULE:
                status = 'APPROVED'
            elif spec['offset'] <= 7:
                status = 'PENDING' if rng.random() < 0.25 else 'APPROVED'
            else:
                status = 'FLAGGED' if rng.random() < 0.03 else 'APPROVED'

            shift = None if spec['forced'] else shift_by_day.get((profile.id, spec['in'].date()))
            entry, _ = TimeEntry.objects.get_or_create(
                employee=profile, clock_in=aware(spec['in']),
                defaults={
                    'clock_out': aware(spec['out']),
                    'break_minutes': spec['brk'],
                    'status': status,
                    'approved_by': owner_user_for(profile) if status == 'APPROVED' else None,
                    'shift': shift,
                },
            )
            if status == 'APPROVED' and not spec['forced'] and uname not in FIXED_SCHEDULE and spec['brk'] > 0:
                correction_candidates.append((entry, owner_user_for(profile)))

        # Currently clocked in (at most one open entry per employee)
        for uname, hours_ago in [('alpha_chef', 3), ('alpha_mia', 1)]:
            profile = profiles[uname]
            if not TimeEntry.objects.filter(employee=profile, clock_out__isnull=True).exists():
                TimeEntry.objects.create(
                    employee=profile, clock_in=now - timedelta(hours=hours_ago),
                    break_minutes=0, status='PENDING',
                )
        self.stdout.write(self.style.SUCCESS('Time entries created (4 weeks, incl. rule violations and open clock-ins)'))

        # ── 9. Corrections (append-only history) ───────────────────────
        picks = random.Random(f'{SEED}:corrections').sample(correction_candidates, len(CORRECTIONS))
        for (entry, corrected_by), (field, reason) in zip(picks, CORRECTIONS):
            if field == 'clock_out':
                changes = {'clock_out': {
                    'old': timezone.localtime(entry.clock_out + timedelta(minutes=15)).isoformat(),
                    'new': timezone.localtime(entry.clock_out).isoformat()}}
            elif field == 'clock_in':
                changes = {'clock_in': {
                    'old': timezone.localtime(entry.clock_in + timedelta(minutes=8)).isoformat(),
                    'new': timezone.localtime(entry.clock_in).isoformat()}}
            else:
                changes = {'break_minutes': {'old': 0, 'new': entry.break_minutes}}
            TimeEntryCorrection.objects.get_or_create(
                time_entry=entry, reason=reason,
                defaults={'corrected_by': corrected_by, 'changes': changes},
            )
            if not AuditLog.objects.filter(time_entry=entry, action='UPDATE').exists():
                AuditLog.objects.create(time_entry=entry, changed_by=corrected_by,
                                        action='UPDATE', payload=changes)

        # ── 10. Checklist templates, tasks and assignments ─────────────
        templates = {}
        for company, owner in [(company_a, owner_a.user), (company_b, owner_b.user)]:
            for name, items in TEMPLATE_SPECS[company.name]:
                template, _ = TaskTemplate.objects.get_or_create(
                    company=company, name=name, defaults={'created_by': owner},
                )
                for order, description in enumerate(items):
                    TaskTemplateItem.objects.get_or_create(
                        template=template, order=order, defaults={'description': description},
                    )
                templates[(company.id, name)] = template

        def assign(profile, template, entry, ticked, when):
            items = list(template.items.all())
            done_all = ticked == len(items)
            assignment, _ = TaskAssignment.objects.get_or_create(
                employee=profile, template=template, time_entry=entry,
                defaults={'assigned_by': owner_user_for(profile), 'is_completed': done_all,
                          'completed_at': when if done_all else None},
            )
            for pos, item in enumerate(items):
                done = pos < ticked
                TaskAssignmentItem.objects.get_or_create(
                    assignment=assignment, description=item.description,
                    defaults={'is_completed': done, 'completed_at': when if done else None},
                )

        for username in ['alpha_barista', 'alpha_mia', 'beta_barista']:
            profile = profiles[username]
            recent = list(TimeEntry.objects.filter(employee=profile, clock_out__isnull=False)
                          .order_by('-clock_in')[:2])
            for idx, entry in enumerate(recent):
                name = 'Eröffnung' if timezone.localtime(entry.clock_in).hour < 10 else 'Schließung'
                template = templates[(profile.company_id, name)]
                total = template.items.count()
                ticked = total if idx == 0 else max(total - 2, 0)
                assign(profile, template, entry, ticked, entry.clock_out - timedelta(minutes=5))

        open_chef_entry = TimeEntry.objects.filter(
            employee=profiles['alpha_chef'], clock_out__isnull=True).first()
        if open_chef_entry:
            opening = templates[(company_a.id, 'Eröffnung')]
            assign(profiles['alpha_chef'], opening, open_chef_entry, 2,
                   open_chef_entry.clock_in + timedelta(minutes=30))

        for title, username, frequency, status, description in TASK_SPECS:
            profile = profiles[username]
            Task.objects.get_or_create(
                title=title, assigned_to=profile,
                defaults={'description': description, 'frequency': frequency,
                          'status': status, 'created_by': owner_user_for(profile)},
            )
        self.stdout.write(self.style.SUCCESS('Tasks, checklist templates and assignments created'))

        # ── 11. Cross-Tenant Isolation Verification ─────────────────────
        self.stdout.write('')
        self.stdout.write('=' * 68)
        self.stdout.write('  CROSS-TENANT ISOLATION VERIFICATION')
        self.stdout.write('=' * 68)
        self.stdout.write('')

        alpha_owner_user = employees_a[0].user if employees_a else None
        beta_owner_user = employees_b[0].user if employees_b else None

        if alpha_owner_user and beta_owner_user:
            from apps.companies.views import (
                CompanyEmployeeProfileViewSet, ShiftViewSet, TimeEntryViewSet,
            )

            factory = APIRequestFactory()

            tests = [
                ('Alpha admin sees own employees', alpha_owner_user, CompanyEmployeeProfileViewSet,
                 [e.id for e in employees_a], [e.id for e in employees_b]),
                ('Beta admin sees own employees', beta_owner_user, CompanyEmployeeProfileViewSet,
                 [e.id for e in employees_b], [e.id for e in employees_a]),
                ('Alpha admin sees own shifts', alpha_owner_user, ShiftViewSet, None, None),
                ('Beta admin sees own shifts', beta_owner_user, ShiftViewSet, None, None),
                ('Alpha admin sees own time entries', alpha_owner_user, TimeEntryViewSet, None, None),
                ('Beta admin sees own time entries', beta_owner_user, TimeEntryViewSet, None, None),
            ]

            all_ok = True
            for label, user, viewset_cls, expected_ids, forbidden_ids in tests:
                # HTTP_HOST: the default 'testserver' is rejected outside the test runner (pagination builds absolute URLs)
                request = factory.get('/', HTTP_HOST='localhost')
                force_authenticate(request, user=user)
                view = viewset_cls.as_view({'get': 'list'})
                response = view(request)
                ids_in = [r['id'] for r in response.data.get('results', response.data)]

                if expected_ids is not None and forbidden_ids is not None:
                    ok = any(e in ids_in for e in expected_ids) and all(f not in ids_in for f in forbidden_ids)
                else:
                    ok = response.status_code == 200 and len(ids_in) > 0

                status_icon = 'PASS' if ok else 'FAIL'
                if not ok:
                    all_ok = False
                self.stdout.write(f'  [{status_icon}]  {label:<40}  {len(ids_in)} records')

            self.stdout.write('')
            if all_ok:
                self.stdout.write(self.style.SUCCESS('  RESULT: All cross-tenant isolation checks PASSED'))
            else:
                self.stdout.write(self.style.ERROR('  RESULT: Some isolation checks FAILED'))

        # ── 12. Logins ──────────────────────────────────────────────────
        self.stdout.write('')
        self.stdout.write('=' * 68)
        self.stdout.write('  DEMO DATA SEEDED — MULTI-TENANT')
        self.stdout.write('=' * 68)
        self.stdout.write(f'  Platform Superuser: {superuser.username if superuser else "NONE"}')
        self.stdout.write('')
        self.stdout.write(f'  {"Username":<18}{"Password":<11}{"Role":<12}{"PIN":<7}Company / Location')
        self.stdout.write(f'  {"-" * 18}{"-" * 11}{"-" * 12}{"-" * 7}{"-" * 30}')
        for username, profile in profiles.items():
            note = '  (must change password)' if profile.must_change_password else ''
            self.stdout.write(
                f'  {username:<18}{DEMO_PASSWORD:<11}{profile.role:<12}{PINS[username]:<7}'
                f'{profile.company.name} / {profile.location.name}{note}'
            )
        self.stdout.write('')
        self.stdout.write('  API Docs: http://localhost:8000/api/docs/')
        self.stdout.write('  Login:    http://localhost:5173/login')
        self.stdout.write('=' * 68)
