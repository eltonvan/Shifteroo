from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from rest_framework.authtoken.models import Token
from apps.companies.tests.factory import (
    setup_full_test_context, create_user,
)
from apps.tasks.models import Task, TimesheetEntry, TimeCard
from datetime import date


class TaskAPITests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']
        self.other_profile = ctx['profile_b']
        self.user = ctx['user_a']
        self.company = ctx['company_a']

        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    def test_create_task(self):
        response = self.client.post('/api/tasks/', {
            'title': 'Clean kitchen',
            'assigned_to_id': self.profile.id,
            'frequency': 'DAILY',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data['title'], 'Clean kitchen')

    def test_list_tasks_scoped_to_company(self):
        Task.objects.create(
            title='Our task', assigned_to=self.profile,
            created_by=self.user, frequency='DAILY',
        )
        other_user = create_user(username='other_comp')
        Task.objects.create(
            title='Other task', assigned_to=self.other_profile,
            created_by=other_user, frequency='WEEKLY',
        )
        response = self.client.get('/api/tasks/')
        titles = [item['title'] for item in response.json()['results']]
        self.assertIn('Our task', titles)
        self.assertNotIn('Other task', titles)

    def test_create_task_auto_sets_created_by(self):
        response = self.client.post('/api/tasks/', {
            'title': 'Auto created',
            'assigned_to_id': self.profile.id,
            'frequency': 'WEEKLY',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        task = Task.objects.get(id=response.data['id'])
        self.assertEqual(task.created_by, self.user)

    def test_filter_tasks_by_status(self):
        Task.objects.create(
            title='Pending', assigned_to=self.profile,
            created_by=self.user, frequency='DAILY', status='PENDING',
        )
        Task.objects.create(
            title='Completed', assigned_to=self.profile,
            created_by=self.user, frequency='DAILY', status='COMPLETED',
        )
        response = self.client.get('/api/tasks/?status=COMPLETED')
        titles = [item['title'] for item in response.json()['results']]
        self.assertIn('Completed', titles)
        self.assertNotIn('Pending', titles)

    def test_update_task(self):
        task = Task.objects.create(
            title='Old title', assigned_to=self.profile,
            created_by=self.user, frequency='DAILY',
        )
        response = self.client.patch(f'/api/tasks/{task.id}/', {
            'title': 'New title',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['title'], 'New title')

    def test_delete_task(self):
        task = Task.objects.create(
            title='Doomed', assigned_to=self.profile,
            created_by=self.user, frequency='DAILY',
        )
        response = self.client.delete(f'/api/tasks/{task.id}/')
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Task.objects.filter(id=task.id).exists())


class TimesheetEntryAPITests(TestCase):
    def setUp(self):
        ctx = setup_full_test_context()
        self.profile = ctx['profile_a']
        self.other_profile = ctx['profile_b']
        self.user = ctx['user_a']

        self.client = APIClient()
        token, _ = Token.objects.get_or_create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    def test_create_timesheet_entry(self):
        response = self.client.post('/api/timesheet-entries/', {
            'employee_id': self.profile.id,
            'week_start_date': '2026-07-20',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_scoped_to_company(self):
        ours = TimesheetEntry.objects.create(
            employee=self.profile, week_start_date=date(2026, 7, 20),
        )
        theirs = TimesheetEntry.objects.create(
            employee=self.other_profile, week_start_date=date(2026, 7, 20),
        )
        response = self.client.get('/api/timesheet-entries/')
        ids = [item['id'] for item in response.json()['results']]
        self.assertIn(ours.id, ids)
        self.assertNotIn(theirs.id, ids)
