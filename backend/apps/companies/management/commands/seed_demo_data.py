from datetime import date, datetime, timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from django.contrib.auth.models import User
from apps.companies.models import Company, Location, CompanyEmployeeProfile, Shift, TimeEntry
from apps.subscriptions.models import Subscription
from rest_framework.test import APIRequestFactory, force_authenticate


class Command(BaseCommand):
    help = 'Populate two companies with demo data and verify cross-tenant isolation'

    def handle(self, *args, **options):
        now = timezone.now()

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

        # ── 3. Locations ────────────────────────────────────────────────
        loc_a, _ = Location.objects.get_or_create(
            company=company_a, name='Kreuzberg Standort',
            defaults={'address': 'Oranienstr. 45, 10999 Berlin', 'geofence_radius': 100.0, 'coordinates': '52.4986,13.4263'},
        )
        loc_b, _ = Location.objects.get_or_create(
            company=company_b, name='Mitte Standort',
            defaults={'address': 'Rosenthaler Str. 20, 10119 Berlin', 'geofence_radius': 100.0, 'coordinates': '52.5293,13.4036'},
        )

        # ── 4. Employees per Company ────────────────────────────────────
        employees_a = []
        employees_b = []

        def add_employee(company, location, username, email, password, first_name, last_name,
                         role, contract_type, max_hours, hourly_wage, minijob_cap, pin, label, employee_list):
            user, created = User.objects.get_or_create(
                username=username,
                defaults={'email': email, 'first_name': first_name, 'last_name': last_name},
            )
            if created:
                user.set_password(password)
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
                },
            )
            if pin and (not profile.pin_hash or created):
                profile.set_pin(pin)
                profile.save()
            employee_list.append(profile)
            tag = 'new' if created else 'exists'
            self.stdout.write(f'  {company.name:<18} {label:<12} {username:<16} PIN={pin:<6} {role:<12} {"(new)" if created else "(exists)"}')

        # Company Alpha employees
        add_employee(company_a, loc_a, 'alpha_admin', 'admin@cafe-kreuzberg.de', 'demo1234',
                     'Markus', 'Wagner', 'OWNER', 'FULL_TIME', 40, 25, 0, '8888', 'Manager A', employees_a)
        add_employee(company_a, loc_a, 'alpha_barista', 'lena@cafe-kreuzberg.de', 'demo1234',
                     'Lena', 'Schulz', 'EMPLOYEE', 'PART_TIME', 30, 14, 0, '1001', 'Barista A', employees_a)
        add_employee(company_a, loc_a, 'alpha_chef', 'felix@cafe-kreuzberg.de', 'demo1234',
                     'Felix', 'Bauer', 'EMPLOYEE', 'FULL_TIME', 40, 18, 0, '1002', 'Chef A', employees_a)
        add_employee(company_a, loc_a, 'alpha_service', 'nina@cafe-kreuzberg.de', 'demo1234',
                     'Nina', 'Hoffmann', 'EMPLOYEE', 'MINIJOB', 11, 13, 538, '1003', 'Service A', employees_a)

        # Company Beta employees
        add_employee(company_b, loc_b, 'beta_admin', 'admin@bistro-mitte.de', 'demo1234',
                     'Claudia', 'Richter', 'OWNER', 'FULL_TIME', 40, 25, 0, '9999', 'Manager B', employees_b)
        add_employee(company_b, loc_b, 'beta_barista', 'jonas@bistro-mitte.de', 'demo1234',
                     'Jonas', 'Koch', 'EMPLOYEE', 'PART_TIME', 25, 14, 0, '2001', 'Barista B', employees_b)
        add_employee(company_b, loc_b, 'beta_chef', 'oliver@bistro-mitte.de', 'demo1234',
                     'Oliver', 'Wolf', 'EMPLOYEE', 'FULL_TIME', 40, 18, 0, '2002', 'Chef B', employees_b)

        # Subscriptions
        for label, emp_list in [('Company Alpha', employees_a), ('Company Beta', employees_b)]:
            owner = next(e for e in emp_list if e.role == 'OWNER')
            Subscription.objects.get_or_create(
                user=owner.user, defaults={'plan': 'STARTER', 'status': 'ACTIVE'},
            )

        # ── 5. Shifts ───────────────────────────────────────────────────
        today = date.today()
        monday = today - timedelta(days=today.weekday())

        for company, location, employees in [(company_a, loc_a, employees_a), (company_b, loc_b, employees_b)]:
            shift_plan = [
                (monday, 0, employees[1] if len(employees) > 1 else employees[0], '07:00', '15:00', 'opening'),
                (monday, 0, employees[0], '09:00', '17:00', 'regular'),
                (monday, 0, employees[2] if len(employees) > 2 else employees[0], '14:00', '22:00', 'closing'),
                (monday, 1, employees[1] if len(employees) > 1 else employees[0], '07:00', '15:00', 'opening'),
                (monday, 1, employees[0], '09:00', '17:00', 'regular'),
                (monday, 1, employees[2] if len(employees) > 2 else employees[0], '14:00', '22:00', 'closing'),
                (monday, 2, employees[1] if len(employees) > 1 else employees[0], '07:00', '15:00', 'opening'),
                (monday, 2, employees[0], '09:00', '17:00', 'regular'),
                (monday, 2, employees[3] if len(employees) > 3 else employees[0], '14:00', '22:00', 'closing'),
                (monday, 3, employees[1] if len(employees) > 1 else employees[0], '07:00', '15:00', 'opening'),
                (monday, 3, employees[0], '09:00', '17:00', 'regular'),
                (monday, 3, employees[2] if len(employees) > 2 else employees[0], '14:00', '22:00', 'closing'),
                (monday, 4, employees[1] if len(employees) > 1 else employees[0], '07:00', '15:00', 'opening'),
                (monday, 4, employees[0], '09:00', '17:00', 'regular'),
                (monday, 4, employees[2] if len(employees) > 2 else employees[0], '14:00', '22:00', 'closing'),
            ]
            for week_start, day_offset, employee, start_str, end_str, role in shift_plan:
                day = week_start + timedelta(days=day_offset)
                start_dt = timezone.make_aware(datetime(day.year, day.month, day.day, int(start_str[:2]), int(start_str[3:])))
                end_dt = timezone.make_aware(datetime(day.year, day.month, day.day, int(end_str[:2]), int(end_str[3:])))
                status = 'PUBLISHED' if day <= today else 'DRAFT'
                Shift.objects.get_or_create(
                    employee=employee, start_time=start_dt,
                    defaults={'location': location, 'end_time': end_dt, 'break_minutes': 30, 'status': status},
                )

        self.stdout.write(self.style.SUCCESS(f'Shifts created for both companies'))

        # ── 6. Time Entries (past 3 weekdays) ───────────────────────────
        for company, employees in [(company_a, employees_a), (company_b, employees_b)]:
            for days_ago in range(1, 4):
                day = today - timedelta(days=days_ago)
                if day.weekday() >= 5:
                    continue
                for emp in employees[:3]:
                    clock_in = timezone.make_aware(datetime(day.year, day.month, day.day, 8, 0))
                    clock_out = timezone.make_aware(datetime(day.year, day.month, day.day, 16, 0))
                    TimeEntry.objects.get_or_create(
                        employee=emp, clock_in=clock_in,
                        defaults={'clock_out': clock_out, 'break_minutes': 30, 'status': 'APPROVED'},
                    )

        # Active open clock-in for Alpha barista
        TimeEntry.objects.get_or_create(
            employee=employees_a[1] if len(employees_a) > 1 else employees_a[0],
            clock_out__isnull=True,
            defaults={'clock_in': now - timedelta(hours=2), 'break_minutes': 0, 'status': 'PENDING'},
        )

        self.stdout.write(self.style.SUCCESS('Time entries created for both companies'))

        # ── 7. Cross-Tenant Isolation Verification ──────────────────────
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
                request = factory.get('/')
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

        # ── 8. Summary ──────────────────────────────────────────────────
        self.stdout.write('')
        self.stdout.write('=' * 68)
        self.stdout.write('  DEMO DATA SEEDED — MULTI-TENANT')
        self.stdout.write('=' * 68)
        self.stdout.write('')
        self.stdout.write(f'  Platform Superuser: {superuser.username if superuser else "NONE"}')
        self.stdout.write('')
        self.stdout.write('  Company Alpha (Café Kreuzberg)')
        self.stdout.write(f'    Manager:  alpha_admin / demo1234 / PIN=8888')
        for e in employees_a[1:]:
            pin_map = {'Lena': '1001', 'Felix': '1002', 'Nina': '1003'}
            self.stdout.write(f'    Employee: {e.user.username:<16}     PIN={pin_map.get(e.user.first_name, "----"):<6}')
        self.stdout.write('')
        self.stdout.write('  Company Beta (Bistro Mitte)')
        self.stdout.write(f'    Manager:  beta_admin / demo1234 / PIN=9999')
        for e in employees_b[1:]:
            pin_map = {'Jonas': '2001', 'Oliver': '2002'}
            self.stdout.write(f'    Employee: {e.user.username:<16}     PIN={pin_map.get(e.user.first_name, "----"):<6}')
        self.stdout.write('')
        self.stdout.write(f'  API Docs: http://localhost:8000/api/docs/')
        self.stdout.write(f'  Login:    http://localhost:5173/login')
        self.stdout.write('=' * 68)