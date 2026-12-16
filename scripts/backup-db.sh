#!/usr/bin/env bash
# Nightly PostgreSQL backup for Ricochet. Meant to be run by cron on the Pi.
# Exit codes: 0 = dump done and copied off the Pi, 2 = dump done but no off-Pi copy configured,
# 3 = dump done and copied, but the old off-Pi copies could not be deleted (they pile up).
set -euo pipefail
# The dumps hold emails and password hashes: readable by their owner only.
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_DIR="$(cd "${COMPOSE_DIR:-$SCRIPT_DIR/..}" && pwd)"
ENV_FILE="$COMPOSE_DIR/.env"

# Values already set in the environment win over .env (read without sourcing, so nothing is echoed).
get_env() {
  local key="$1" line
  if [ -n "${!key:-}" ]; then printf '%s' "${!key}"; return; fi
  [ -f "$ENV_FILE" ] || return 0
  line="$(grep -E "^${key}=" "$ENV_FILE" | tail -n 1 || true)"
  line="${line#*=}"
  line="${line%\"}"; line="${line#\"}"
  printf '%s' "$line"
}

POSTGRES_USER="$(get_env POSTGRES_USER)"
POSTGRES_DB="$(get_env POSTGRES_DB)"
BACKUP_DIR="$(get_env BACKUP_DIR)"
BACKUP_KEEP_DAYS="$(get_env BACKUP_KEEP_DAYS)"
BACKUP_RCLONE_REMOTE="$(get_env BACKUP_RCLONE_REMOTE)"

: "${POSTGRES_USER:?POSTGRES_USER missing (set it in $ENV_FILE)}"
: "${POSTGRES_DB:?POSTGRES_DB missing (set it in $ENV_FILE)}"
BACKUP_DIR="${BACKUP_DIR:-backups}"
case "$BACKUP_DIR" in /*) ;; *) BACKUP_DIR="$COMPOSE_DIR/${BACKUP_DIR#./}" ;; esac
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
case "$BACKUP_KEEP_DAYS" in
  ""|*[!0-9]*|0) echo "backup-db: BACKUP_KEEP_DAYS must be a positive integer (got '$BACKUP_KEEP_DAYS')" >&2; exit 1 ;;
esac

mkdir -p "$BACKUP_DIR"
BACKUP_DIR="$(cd "$BACKUP_DIR" && pwd)"
FILE="$BACKUP_DIR/ricochet-$(date +%F).dump"
TMP="$FILE.part"

compose() {
  docker compose --project-directory "$COMPOSE_DIR" -f "$COMPOSE_DIR/docker-compose.yml" "$@"
}

trap 'rm -f "$TMP"' EXIT
compose exec -T db pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > "$TMP"
[ -s "$TMP" ] || { echo "backup-db: dump is empty" >&2; exit 1; }
mv "$TMP" "$FILE"
echo "backup-db: wrote $FILE"

COPIED=0
REMOTE_PRUNED=1
if [ -n "$BACKUP_RCLONE_REMOTE" ]; then
  rclone copy "$FILE" "$BACKUP_RCLONE_REMOTE"
  echo "backup-db: copied to $BACKUP_RCLONE_REMOTE"
  COPIED=1
  # Same retention off the Pi (the privacy policy states it): keep BACKUP_KEEP_DAYS daily dumps.
  # The 12 hour margin spares tonight's copy even with BACKUP_KEEP_DAYS=1.
  # --b2-hard-delete: on Backblaze B2 a plain delete only hides the file and keeps it; other remotes ignore it.
  if ! rclone delete "$BACKUP_RCLONE_REMOTE" --b2-hard-delete --include 'ricochet-*.dump' --min-age "$((10#$BACKUP_KEEP_DAYS * 24 - 12))h"; then
    echo "backup-db: WARNING old copies were not deleted from $BACKUP_RCLONE_REMOTE" >&2
    REMOTE_PRUNED=0
  fi
fi

# Prune after the off-Pi copy so a retention problem cannot skip it.
find "$BACKUP_DIR" -maxdepth 1 -name 'ricochet-*.dump' -mtime "+$((10#$BACKUP_KEEP_DAYS - 1))" -delete

if [ "$COPIED" -eq 0 ]; then
  echo "backup-db: WARNING no off-Pi copy (BACKUP_RCLONE_REMOTE is not set), the backup only exists on the Pi" >&2
  exit 2
fi
if [ "$REMOTE_PRUNED" -eq 0 ]; then
  exit 3
fi
