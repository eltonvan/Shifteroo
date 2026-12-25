# Shifteroo

Zeiterfassung und Dienstplan für kleine Schichtbetriebe: Web-App, Stempeluhr auf einem Tablet (auch offline, PIN oder NFC) und Android-App.

Time clock and shift planning for small shift businesses in Germany: web app, shared tablet time clock (works offline) and Android app.

## Stack

| Part | Technology |
|---|---|
| `backend/` | Python 3.12, Django 6.1, Django REST Framework, PostgreSQL 17 (SQLite when `POSTGRES_DB` is unset) |
| `frontend/` | React 18, TypeScript, Vite, Tailwind; Android app with Capacitor |
| Deployment | One Docker image (`Dockerfile`) that serves API and web app, `docker-compose.yml` with PostgreSQL |

## Development

```sh
# Backend on http://localhost:8000
cd backend
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py migrate && .venv/bin/python manage.py createcachetable
.venv/bin/python manage.py runserver

# Frontend on http://localhost:5173
cd frontend
npm ci
npm run dev
```

`manage.py seed_demo_data` fills a development database with example companies.

## Tests

```sh
cd backend && .venv/bin/python manage.py test
cd frontend && npx tsc --noEmit && npx vitest run && npx vite build
```

GitHub runs the same checks, with PostgreSQL, for every push (`.github/workflows/tests.yml`).

After changing the API: `manage.py spectacular --file schema.yml`.

## Production

Copy `.env.production.example` to `.env.production` and fill it in. Migrations run when the container starts.

- `GET /api/health/` answers 200 while app and database work. Point an uptime monitor at it.
- `scripts/backup_postgres.sh` makes a checked nightly database backup; it can report to a monitor (`BACKUP_PING_URL`).
- `manage.py billing_daily` must run once a day when billing is in use.
