#!/bin/sh
# Nightly backup of the Postgres container to a folder on the host.
#   crontab:  0 3 * * * /path/to/shifteroo/scripts/backup_postgres.sh >> $HOME/shifteroo-backup.log 2>&1
# Restore:   gunzip -c FILE | docker exec -i shifteroo-db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists'
set -eu
DIR="${BACKUP_DIR:-$HOME/backups/shifteroo}"
KEEP="${KEEP:-14}"
CONTAINER="${DB_CONTAINER:-shifteroo-db}"
mkdir -p "$DIR"
chmod 700 "$DIR"
FILE="$DIR/shifteroo-$(date +%Y%m%d-%H%M%S).dump.gz"
# Custom format is compressed and restores selectively; gzip on top is cheap insurance for small dumps.
docker exec "$CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' | gzip > "$FILE.partial"
mv "$FILE.partial" "$FILE"
chmod 600 "$FILE"
# Keep the newest $KEEP copies.
ls -1t "$DIR"/shifteroo-*.dump.gz | tail -n +$((KEEP + 1)) | while read -r old; do rm -- "$old"; done
echo "$(date '+%Y-%m-%d %H:%M:%S') backup written: $FILE ($(du -h "$FILE" | cut -f1))"
