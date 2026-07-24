from django.db import models
from django.contrib.auth.models import User

class Task(models.Model):
    FREQUENCY_CHOICES = [
        ('DAILY', 'Daily'),
        ('WEEKLY', 'Weekly'),
        ('MONTHLY', 'Monthly'),
    ]

    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('IN_PROGRESS', 'In Progress'),
        ('COMPLETED', 'Completed'),
    ]

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    assigned_to = models.ForeignKey('companies.CompanyEmployeeProfile', on_delete=models.CASCADE)
    frequency = models.CharField(max_length=20, choices=FREQUENCY_CHOICES)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    created_by = models.ForeignKey(User, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title

    class Meta:
        ordering = ['-created_at']


class TaskTemplate(models.Model):
    """A checklist template like 'Closing', 'Cleaning', 'Opening'."""
    company = models.ForeignKey('companies.Company', on_delete=models.CASCADE)
    name = models.CharField(max_length=200)
    created_by = models.ForeignKey(User, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

    class Meta:
        ordering = ['name']


class TaskTemplateItem(models.Model):
    """Individual item within a template."""
    template = models.ForeignKey(TaskTemplate, on_delete=models.CASCADE, related_name='items')
    description = models.CharField(max_length=500)
    order = models.IntegerField(default=0)

    def __str__(self):
        return f'{self.template.name}: {self.description}'

    class Meta:
        ordering = ['order']


class TaskAssignment(models.Model):
    """An assignment of a template to an employee for a specific shift/time entry."""
    employee = models.ForeignKey('companies.CompanyEmployeeProfile', on_delete=models.CASCADE)
    template = models.ForeignKey(TaskTemplate, on_delete=models.CASCADE, null=True, blank=True)
    assigned_by = models.ForeignKey(User, on_delete=models.CASCADE)
    assigned_at = models.DateTimeField(auto_now_add=True)
    time_entry = models.ForeignKey('companies.TimeEntry', on_delete=models.SET_NULL, null=True, blank=True)
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f'{self.employee} — {self.template}'

    class Meta:
        ordering = ['-assigned_at']


class TaskAssignmentItem(models.Model):
    """Completion status of each item in an assignment."""
    assignment = models.ForeignKey(TaskAssignment, on_delete=models.CASCADE, related_name='items')
    description = models.CharField(max_length=500)
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f'{self.description}: {"✓" if self.is_completed else "○"}'


class TimesheetEntry(models.Model):
    STATUS_CHOICES = [
        ('DRAFT', 'Draft'),
        ('SUBMITTED', 'Submitted'),
        ('APPROVED', 'Approved'),
        ('REJECTED', 'Rejected'),
    ]

    employee = models.ForeignKey('companies.CompanyEmployeeProfile', on_delete=models.CASCADE)
    week_start_date = models.DateField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='DRAFT')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Timesheet {self.employee.user.get_full_name()} - Week of {self.week_start_date}"

    class Meta:
        ordering = ['-week_start_date']


class TimeCard(models.Model):
    employee = models.ForeignKey('companies.CompanyEmployeeProfile', on_delete=models.CASCADE)
    timesheet_entry = models.ForeignKey(TimesheetEntry, on_delete=models.CASCADE, related_name='timecards')
    date = models.DateField()
    hours_worked = models.DecimalField(max_digits=5, decimal_places=2)
    break_duration = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"TimeCard {self.employee.user.get_full_name()} - {self.date}"

    class Meta:
        ordering = ['-date']