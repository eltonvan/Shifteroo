from django.db import models
from django.contrib.auth.models import User

# Company model
class Company(models.Model):
    name = models.CharField(max_length=255)
    address = models.TextField()
    tax_id = models.CharField(max_length=100, unique=True)

    def __str__(self):
        return self.name

# Location model
class Location(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    name = models.CharField(max_length=255)
    address = models.TextField()
    geofence_radius = models.FloatField(help_text="Radius in meters")
    coordinates = models.CharField(max_length=255, help_text="Latitude,Longitude")

    def __str__(self):
        return self.name

# EmployeeProfile model for companies app
class CompanyEmployeeProfile(models.Model):
    CONTRACT_TYPES = [
        ('FULL_TIME', 'Full Time'),
        ('PART_TIME', 'Part Time'),
        ('MINIJOB', 'Minijob'),
    ]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='company_employeeprofile')
    location = models.ForeignKey('locations.Location', on_delete=models.CASCADE)
    contract_type = models.CharField(max_length=20, choices=CONTRACT_TYPES)
    max_hours_per_week = models.FloatField(default=40.0)
    hourly_wage = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    minijob_monthly_cap = models.DecimalField(max_digits=10, decimal_places=2, default=538.00)

    def __str__(self):
        return f"{self.user.first_name} {self.user.last_name}"

# Shift model
class Shift(models.Model):
    SHIFT_STATUS_CHOICES = [
        ('DRAFT', 'Draft'),
        ('PUBLISHED', 'Published'),
    ]
    
    location = models.ForeignKey(Location, on_delete=models.CASCADE)
    employee = models.ForeignKey(CompanyEmployeeProfile, on_delete=models.CASCADE)
    start_time = models.DateTimeField()
    end_time = models.DateTimeField()
    break_minutes = models.IntegerField(default=0)
    status = models.CharField(max_length=20, choices=SHIFT_STATUS_CHOICES, default='DRAFT')
    
    def __str__(self):
        return f"Shift {self.start_time} - {self.end_time}"

# TimeEntry model
class TimeEntry(models.Model):
    TIME_ENTRY_STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('APPROVED', 'Approved'),
        ('FLAGGED', 'Flagged'),
    ]

    employee = models.ForeignKey(CompanyEmployeeProfile, on_delete=models.CASCADE)
    shift = models.ForeignKey(Shift, on_delete=models.SET_NULL, null=True, blank=True)
    clock_in = models.DateTimeField()
    clock_out = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=20, choices=TIME_ENTRY_STATUS_CHOICES, default='PENDING')

    def __str__(self):
        return f"{self.employee.user.first_name} {self.employee.user.last_name} - {self.clock_in}"

# AuditLog model
class AuditLog(models.Model):
    ACTION_CHOICES = [
        ('CREATE', 'Create'),
        ('UPDATE', 'Update'),
        ('DELETE', 'Delete'),
    ]

    time_entry = models.ForeignKey(TimeEntry, on_delete=models.CASCADE)
    changed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    payload = models.JSONField()
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.action} - {self.time_entry}"