#!/usr/bin/env bash
# Back up a Savdo database before a migration, then prove the backup restores.
#
#   scripts/db-backup.sh <label> [database-url]
#
# The database URL defaults to $DATABASE_URL (or the one in .env). For production, open the tunnel first:
#   railway connect Postgres --tunnel-only --port 54329
# and pass that URL.
#
# Writes ~/savdo-backups/<label>-<YYYY-MM-DD-HHMM>.dump (pg_dump custom format), restores it into a throwaway
# database on the LOCAL Postgres server ($RESTORE_CHECK_URL, default: the server in .env's DATABASE_URL), compares
# the row count of every table with the source, and drops the throwaway database. Exits non-zero if anything differs.
set -euo pipefail

label="${1:?usage: scripts/db-backup.sh <label> [database-url]}"
[[ "$label" =~ ^[a-z0-9-]+$ ]] || { echo "label: lowercase letters, digits and dashes only" >&2; exit 2; }

cd "$(dirname "$0")/.."
env_url() { grep -E '^DATABASE_URL=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"'"'"; }
source_url="${2:-${DATABASE_URL:-$(env_url)}}"
[[ -n "$source_url" ]] || { echo "No database URL: pass one or set DATABASE_URL" >&2; exit 2; }
local_url="${RESTORE_CHECK_URL:-$(env_url)}"
[[ -n "$local_url" ]] || { echo "No local Postgres for the restore check: set RESTORE_CHECK_URL" >&2; exit 2; }

dir="$HOME/savdo-backups"
mkdir -p "$dir"
file="$dir/$label-$(date +%Y-%m-%d-%H%M).dump"
check_db="savdo_restore_check_$(date +%s)"
# Same server and credentials as the local URL, different database name (drops any ?query too).
check_url="$(sed -E "s#/[^/?]+(\?.*)?\$#/$check_db#" <<<"$local_url")"
admin_url="$(sed -E "s#/[^/?]+(\?.*)?\$#/postgres#" <<<"$local_url")"

cleanup() { psql -q "$admin_url" -c "DROP DATABASE IF EXISTS \"$check_db\"" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "Dumping to $file"
pg_dump --format=custom --no-owner --no-privileges --file="$file" "$source_url"

echo "Restoring into throwaway database $check_db"
psql -q "$admin_url" -c "CREATE DATABASE \"$check_db\"" >/dev/null
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$check_url" "$file"

counts() {
  local url="$1" sql
  sql="$(psql -At "$url" -c "SELECT string_agg(format('SELECT %L, count(*) FROM public.%I', tablename, tablename), ' UNION ALL ' ORDER BY tablename) FROM pg_tables WHERE schemaname = 'public'")"
  [[ -n "$sql" ]] || return 0
  # Sorted here, not in SQL: the two servers may collate "_" differently.
  psql -At -F ' ' "$url" -c "$sql" | LC_ALL=C sort
}

src_counts="$(counts "$source_url")"
dst_counts="$(counts "$check_url")"
if [[ "$src_counts" != "$dst_counts" ]]; then
  echo "Restore check FAILED: row counts differ" >&2
  diff <(echo "$src_counts") <(echo "$dst_counts") >&2 || true
  exit 1
fi

tables="$(grep -c . <<<"$src_counts" || true)"
rows="$(awk '{s += $2} END {print s + 0}' <<<"$src_counts")"
echo "Backup OK: $file ($(du -h "$file" | cut -f1)), $tables tables and $rows rows restored and matched."
