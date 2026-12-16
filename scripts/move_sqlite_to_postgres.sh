#!/bin/sh
# One-off cutover: moves the SQLite database in the app's /data volume into Postgres.
# Run from the repository checkout. Uses the same compose files as normal deploys:
#   COMPOSE_FILES="-f docker-compose.yml -f docker-compose.homelab.yml" ./scripts/move_sqlite_to_postgres.sh
# The SQLite file is left untouched as the fallback.
set -eu
COMPOSE="docker compose ${COMPOSE_FILES:--f docker-compose.yml -f docker-compose.homelab.yml}"

echo "1/5 stopping the app so nothing is written during the move"
$COMPOSE stop app || true

echo "2/5 starting Postgres"
$COMPOSE up -d --wait db

echo "3/5 exporting the SQLite data (POSTGRES_DB is blanked so the app reads SQLite)"
$COMPOSE run --rm --no-deps -e POSTGRES_DB= app python manage.py dumpdata \
  --natural-foreign --natural-primary \
  -e contenttypes -e auth.permission -e admin.logentry -e sessions.session \
  -o /data/dump.json

echo "4/5 creating the tables in Postgres and loading the data"
$COMPOSE run --rm app sh -c 'python manage.py migrate --noinput && python manage.py loaddata /data/dump.json'

echo "5/5 starting the app on Postgres, removing the export"
$COMPOSE up -d app
$COMPOSE run --rm --no-deps app rm -f /data/dump.json
echo "done"
