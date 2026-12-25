#!/bin/sh
# Nightly backup of the Postgres container to a folder on the host.
#   crontab:  0 3 * * * /path/to/shifteroo/scripts/backup_postgres.sh >> $HOME/shifteroo-backup.log 2>&1
# Restore:   docker exec -i shifteroo-db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < FILE.dump
#            (older FILE.dump.gz: gunzip -c FILE.dump.gz | docker exec ... )
#
# Fails loudly: a dump that is incomplete or unreadable is thrown away, older copies are kept, and the
# exit code is not 0. Set BACKUP_PING_URL to the address of a "dead man's switch" monitor (it alarms when
# no ping arrives) to be told about failed AND missing runs.
set -eu
DIR="${BACKUP_DIR:-$HOME/backups/shifteroo}"
KEEP="${KEEP:-14}"
CONTAINER="${DB_CONTAINER:-shifteroo-db}"
PING="${BACKUP_PING_URL:-}"
now() { date '+%Y-%m-%d %H:%M:%S'; }

mkdir -p "$DIR"
chmod 700 "$DIR"
umask 077
FILE="$DIR/shifteroo-$(date +%Y%m%d-%H%M%S).dump"

finish() {
  code=$?
  rm -f "$FILE.partial"
  if [ "$code" -ne 0 ]; then
    echo "$(now) BACKUP FAILED (exit $code). Older copies were kept." >&2
    [ -z "$PING" ] || curl -fsS -m 10 --retry 3 -o /dev/null "$PING/fail" || true
  fi
}
trap finish EXIT

# No pipe here: the shell would only see the exit code of its last command, not pg_dump's.
# The custom format (-Fc) is already compressed.
docker exec "$CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$FILE.partial"

# Readable, and with the data of the table that matters most?
CONTENTS=$(docker exec -i "$CONTAINER" pg_restore --list < "$FILE.partial")
case "$CONTENTS" in
  *"TABLE DATA public companies_timeentry "*) ;;
  *) echo "$(now) the dump does not contain the time entries" >&2; exit 1 ;;
esac
mv "$FILE.partial" "$FILE"

# Only after a good backup: keep the newest $KEEP copies (.dump.gz: written by older versions).
find "$DIR" -maxdepth 1 -type f \( -name 'shifteroo-*.dump' -o -name 'shifteroo-*.dump.gz' \) | sort -r \
  | tail -n +$((KEEP + 1)) | while read -r old; do rm -- "$old"; done
echo "$(now) backup written: $FILE ($(du -h "$FILE" | cut -f1))"
[ -z "$PING" ] || curl -fsS -m 10 --retry 3 -o /dev/null "$PING" || echo "$(now) could not reach the monitor" >&2
