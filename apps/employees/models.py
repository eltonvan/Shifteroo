from django.db import models
from django.contrib.auth.models import User

# Create your models here.
class Company(models.Model):
    name = models.CharField(max_length=200)
    address = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def __str__(self):
        return self.name

class Location(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    name = models.CharField(max_length=200)
    address = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def __str__(self):
        return self.name

class EmployeeProfile(models.Model):
    CONTRACT_TYPES = [
        ('FULL_TIME', 'Full Time'),
        ('PART_TIME', 'Part Time'),
        ('MINIJOB', 'Minijob'),
        ('CONTRACT', 'Contract'),
    ]
    
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    location = models.ForeignKey(Location, on_delete=models.CASCADE)
    contract_type = models.CharField(max_length=20, choices=CONTRACT_TYPES)
    hourly_wage = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    minijob_monthly_cap = models.DecimalField(max_digits=10, decimal_places=2, default=450.00)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def __str__(self):
        return f"{self.user.get_full_name()} - {self.contract_type}"

class Shift(models.Model):
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE)
    location = models.ForeignKey(Location, on_delete=models.CASCADE)
    start_time = models.DateTimeField()
    end_time = models.DateTimeField()
    break_minutes = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def __str__(self):
        return f"Shift {self.employee.user.get_full_name()} ({self.start_time} to {self.end_time})"

class TimeEntry(models.Model):
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE)
    clock_in = models.DateTimeField()
    clock_out = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def __str__(self):
        return f"Time Entry {self.employee.user.get_full_name()} ({self.clock_in} to {self.clock_out})"

class AuditLog(models.Model):
    ACTION_TYPES = [
        ('CLOCK_IN', 'Clock In'),
        ('CLOCK_OUT', 'Clock Out'),
        ('SHIFT_CREATE', 'Shift Create'),
        ('SHIFT_UPDATE', 'Shift Update'),
        ('SHIFT_DELETE', 'Shift Delete'),
        ('TIME_ENTRY_CREATE', 'Time Entry Create'),
        ('TIME_ENTRY_UPDATE', 'Time Entry Update'),
        ('TIME_ENTRY_DELETE', 'Time Entry Delete'),
    ]
    
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    action_type = models.CharField(max_length=20, choices=ACTION_TYPES)
    time_entry = models.ForeignKey(TimeEntry, on_delete=models.CASCADE, null=True, blank=True)
    shift = models.ForeignKey(Shift, on_delete=models.CASCADE, null=True, blank=True)
    description = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return f"{self.action_type} by {self.user.username} at {self.created_at}"