"""Consistent copy of a SQLite database (local development), safe while the app is running.

PostgreSQL is backed up with scripts/backup_postgres.sh.

    python manage.py backup_db [--keep 14] [--dir /data/backups]
"""
import sqlite3
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = 'Copy the database to a timestamped file and delete old copies.'

    def add_arguments(self, parser):
        parser.add_argument('--dir', default=None, help='Where to put copies (default: next to the database).')
        parser.add_argument('--keep', type=int, default=14, help='How many copies to keep.')

    def handle(self, *args, dir=None, keep=14, **options):
        if 'sqlite' not in settings.DATABASES['default']['ENGINE']:
            raise CommandError('PostgreSQL is backed up with scripts/backup_postgres.sh')
        source = Path(settings.DATABASES['default']['NAME'])
        if not source.exists():
            raise CommandError(f'No database at {source}')
        target_dir = Path(dir) if dir else source.parent / 'backups'
        target_dir.mkdir(parents=True, exist_ok=True)
        target = target_dir / f'{source.stem}-{datetime.now():%Y%m%d-%H%M%S-%f}.sqlite3'

        # SQLite's own backup API: a plain file copy could catch a half-written page.
        origin, copy = sqlite3.connect(source), sqlite3.connect(target)
        try:
            origin.backup(copy)
        finally:
            copy.close()
            origin.close()
        target.chmod(0o600)

        old = sorted(target_dir.glob(f'{source.stem}-*.sqlite3'))[:-keep] if keep > 0 else []
        for path in old:
            path.unlink()
        self.stdout.write(f'Backup written to {target} ({len(old)} old copies removed)')
