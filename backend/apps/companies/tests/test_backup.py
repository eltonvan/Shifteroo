import sqlite3
import tempfile
from pathlib import Path

from django.core.management import call_command
from django.test import TestCase, override_settings


class BackupTests(TestCase):
    def test_backup_is_a_readable_copy_and_old_ones_are_pruned(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / 'db.sqlite3'
            connection = sqlite3.connect(db)
            connection.execute('create table t (x)')
            connection.execute('insert into t values (42)')
            connection.commit()
            connection.close()
            backups = Path(tmp) / 'out'
            with override_settings(DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': str(db)}}):
                for _ in range(3):
                    call_command('backup_db', dir=str(backups), keep=2)
            copies = sorted(backups.glob('db-*.sqlite3'))
            self.assertEqual(len(copies), 2)
            self.assertEqual(sqlite3.connect(copies[-1]).execute('select x from t').fetchone(), (42,))
