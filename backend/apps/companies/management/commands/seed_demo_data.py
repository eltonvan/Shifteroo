from datetime import date, datetime, timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from django.contrib.auth.models import User
from apps.companies.models import Company, Location, CompanyEmployeeProfile, Shift, TimeEntry
from apps.subscriptions.models import Subscription


class Command(BaseCommand):
    help = 'Populate the database with realistic demo data for development and testing'

    def handle(self, *args, **options):
        now = timezone.now()

        # ── 1. Company & Subscription ───────────────────────────────────
        company, created = Company.objects.get_or_create(
            name='Spree Café Berlin',
            defaults={'address': 'Warschauer Str. 33, 10243 Berlin', 'tax_id': 'DE999999999'},
        )
        self.stdout.write(self.style.SUCCESS(f'Company: {company.name} {"(new)" if created else "(exists)"}'))

        # ── 2. Location ─────────────────────────────────────────────────
        location, created = Location.objects.get_or_create(
            company=company,
            name='Friedrichshain',
            defaults={
                'address': 'Simon-Dach-Str. 12, 10245 Berlin',
                'geofence_radius': 100.0,
                'coordinates': '52.5103,13.4542',
            },
        )
        self.stdout.write(self.style.SUCCESS(f'Location: {location.name} {"(new)" if created else "(exists)"}'))

        # ── 3. Users & Employee Profiles ───────────────────────────────
        employees = []

        def add_employee(username, email, password, first_name, last_name, contract_type, max_hours, hourly_wage,
                         minijob_cap, pin, role):
            user, created = User.objects.get_or_create(username=username, defaults={
                'email': email, 'first_name': first_name, 'last_name': last_name,
            })
            if created:
                user.set_password(password)
                user.save()
            profile, created = CompanyEmployeeProfile.objects.get_or_create(
                user=user, company=company,
                defaults={
                    'location': location,
                    'contract_type': contract_type,
                    'max_hours_per_week': max_hours,
                    'hourly_wage': hourly_wage,
                    'minijob_monthly_cap': minijob_cap,
                },
            )
            if pin and (not profile.pin_hash or created):
                profile.set_pin(pin)
                profile.save()
            employees.append(profile)
            tag = 'new' if created else 'exists'
            self.stdout.write(f'  {role:<12} {user.username:<14} PIN={pin:<6} {"(new)" if created else "(exists)"}')

        add_employee(
            username='manager', email='manager@demo.de', password='demo1234',
            first_name='Anna', last_name='Müller',
            contract_type='FULL_TIME', max_hours=40.0, hourly_wage=25.00,
            minijob_cap=0, pin='1234', role='Manager',
        )
        add_employee(
            username='barista1', email='lisa@demo.de', password='demo1234',
            first_name='Lisa', last_name='Schmidt',
            contract_type='PART_TIME', max_hours=30.0, hourly_wage=14.00,
            minijob_cap=0, pin='1111', role='Barista',
        )
        add_employee(
            username='barista2', email='tom@demo.de', password='demo1234',
            first_name='Tom', last_name='Weber',
            contract_type='PART_TIME', max_hours=25.0, hourly_wage=14.00,
            minijob_cap=0, pin='2222', role='Barista',
        )
        add_employee(
            username='chef1', email='paul@demo.de', password='demo1234',
            first_name='Paul', last_name='Fischer',
            contract_type='FULL_TIME', max_hours=40.0, hourly_wage=18.00,
            minijob_cap=0, pin='3333', role='Chef',
        )
        add_employee(
            username='service1', email='sarah@demo.de', password='demo1234',
            first_name='Sarah', last_name='Klein',
            contract_type='MINIJOB', max_hours=11.0, hourly_wage=13.00,
            minijob_cap=538.00, pin='4444', role='Service',
        )

        # Subscription for manager
        Subscription.objects.get_or_create(
            user=User.objects.get(username='manager'),
            defaults={'plan': 'STARTER', 'status': 'ACTIVE'},
        )

        # ── 4. Shifts for the current week (Mon–Sun) ───────────────────
        today = date.today()
        monday = today - timedelta(days=today.weekday())

        shift_plan = [
            # Monday
            (monday, 0, employees[1], '06:00', '14:00', 'opening'),
            (monday, 0, employees[0], '08:00', '16:00', 'regular'),
            (monday, 0, employees[2], '10:00', '18:00', 'regular'),
            (monday, 0, employees[3], '12:00', '20:00', 'closing'),
            # Tuesday
            (monday, 1, employees[1], '06:00', '14:00', 'opening'),
            (monday, 1, employees[0], '08:00', '16:00', 'regular'),
            (monday, 1, employees[4], '10:00', '14:00', 'regular'),
            (monday, 1, employees[2], '14:00', '22:00', 'closing'),
            (monday, 1, employees[3], '14:00', '23:00', 'closing'),
            # Wednesday
            (monday, 2, employees[1], '06:00', '14:00', 'opening'),
            (monday, 2, employees[0], '09:00', '17:00', 'regular'),
            (monday, 2, employees[2], '12:00', '20:00', 'closing'),
            (monday, 2, employees[3], '12:00', '20:00', 'closing'),
            # Thursday
            (monday, 3, employees[1], '06:00', '14:00', 'opening'),
            (monday, 3, employees[0], '08:00', '16:00', 'regular'),
            (monday, 3, employees[4], '09:00', '13:00', 'regular'),
            (monday, 3, employees[2], '14:00', '22:00', 'closing'),
            # Friday
            (monday, 4, employees[1], '06:00', '14:00', 'opening'),
            (monday, 4, employees[0], '08:00', '16:00', 'regular'),
            (monday, 4, employees[3], '10:00', '18:00', 'regular'),
            (monday, 4, employees[2], '14:00', '22:00', 'closing'),
            # Saturday
            (monday, 5, employees[4], '08:00', '14:00', 'opening'),
            (monday, 5, employees[2], '09:00', '17:00', 'regular'),
            (monday, 5, employees[3], '12:00', '20:00', 'closing'),
            # Sunday
            (monday, 6, employees[1], '09:00', '15:00', 'opening'),
            (monday, 6, employees[2], '10:00', '16:00', 'closing'),
        ]

        # AbZG violation: Tuesday closing (23:00) → Wednesday opening (06:00) = 7h rest
        arbzg_day = monday + timedelta(days=1)
        arbzg_violation_shift = Shift.objects.get_or_create(
            employee=employees[3],
            start_time=timezone.make_aware(datetime(arbzg_day.year, arbzg_day.month, arbzg_day.day, 14, 0)),
            defaults={
                'location': location,
                'end_time': timezone.make_aware(datetime(arbzg_day.year, arbzg_day.month, arbzg_day.day, 23, 0)),
                'break_minutes': 30,
                'status': 'PUBLISHED',
            },
        )[0]
        next_morning = timezone.make_aware(datetime(
            (arbzg_day + timedelta(days=1)).year,
            (arbzg_day + timedelta(days=1)).month,
            (arbzg_day + timedelta(days=1)).day,
            7, 0,
        ))
        arbzg_next_shift = Shift.objects.filter(
            employee=employees[3],
            start_time=next_morning,
        ).first()
        if arbzg_next_shift:
            arbzg_next_shift.status = 'PUBLISHED'
            arbzg_next_shift.save(update_fields=['status'])
        else:
            arbzg_next_shift = Shift.objects.create(
                employee=employees[3], location=location,
                start_time=next_morning,
                end_time=timezone.make_aware(datetime(
                    (arbzg_day + timedelta(days=1)).year,
                    (arbzg_day + timedelta(days=1)).month,
                    (arbzg_day + timedelta(days=1)).day,
                    15, 0,
                )),
                break_minutes=30, status='PUBLISHED',
            )

        shift_count = 0
        for week_start, day_offset, employee, start_str, end_str, role in shift_plan:
            day = week_start + timedelta(days=day_offset)
            start_dt = timezone.make_aware(datetime(day.year, day.month, day.day, int(start_str[:2]), int(start_str[3:])))
            end_dt = timezone.make_aware(datetime(day.year, day.month, day.day, int(end_str[:2]), int(end_str[3:])))
            status = 'PUBLISHED' if day <= today else 'DRAFT'
            Shift.objects.get_or_create(
                employee=employee,
                start_time=start_dt,
                defaults={
                    'location': location,
                    'end_time': end_dt,
                    'break_minutes': 30,
                    'status': status,
                },
            )
            shift_count += 1

        self.stdout.write(self.style.SUCCESS(f'Shifts: {shift_count} created/verified'))

        # ── 5. Time Entries (past 3 days) ──────────────────────────────
        timeentry_count = 0
        for days_ago in range(1, 4):
            day = today - timedelta(days=days_ago)
            if day.weekday() >= 5:
                continue
            for emp in employees[:4]:
                clock_in = timezone.make_aware(datetime(day.year, day.month, day.day, 8, 0))
                clock_out = timezone.make_aware(datetime(day.year, day.month, day.day, 16, 0))
                TimeEntry.objects.get_or_create(
                    employee=emp,
                    clock_in=clock_in,
                    defaults={
                        'clock_out': clock_out,
                        'break_minutes': 30,
                        'status': 'APPROVED',
                    },
                )
                timeentry_count += 1

        # Active open clock-in (2 hours ago)
        open_clock_in = now - timedelta(hours=2)
        TimeEntry.objects.get_or_create(
            employee=employees[1],
            clock_out__isnull=True,
            defaults={
                'clock_in': open_clock_in,
                'break_minutes': 0,
                'status': 'PENDING',
            },
        )
        timeentry_count += 1

        self.stdout.write(self.style.SUCCESS(f'Time entries: {timeentry_count} created/verified'))

        # ── 6. Summary ─────────────────────────────────────────────────
        self.stdout.write('')
        self.stdout.write('=' * 68)
        self.stdout.write('  DEMO DATA SEEDED')
        self.stdout.write('=' * 68)
        self.stdout.write('')
        self.stdout.write('  Web Login (Manager)')
        self.stdout.write(f'    URL:      http://localhost:5173/login')
        self.stdout.write(f'    User:     manager')
        self.stdout.write(f'    Password: demo1234')
        self.stdout.write('')
        self.stdout.write('  Kiosk PINs')
        for emp in employees:
            name = str(emp)
            pins = {0: '1234', 1: '1111', 2: '2222', 3: '3333', 4: '4444'}
            idx = employees.index(emp)
            pin = pins.get(idx, '----')
            contract = emp.get_contract_type_display()
            self.stdout.write(f'    {name:<22} PIN={pin:<6} {contract}')
        self.stdout.write('')
        if arbzg_violation_shift and arbzg_next_shift:
            self.stdout.write('  ArbZG Violation Scenario')
            self.stdout.write(f'    {employees[3]} finishes Tue at 23:00, starts Wed at 07:00')
            self.stdout.write(f'    -> Only 7 hours rest (legal minimum: 11 hours)')
            self.stdout.write('')
        self.stdout.write(f'  API Docs: http://localhost:8000/api/docs/')
        self.stdout.write('=' * 68)