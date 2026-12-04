#!/usr/bin/env bash
# Installed on the server as /opt/apps/1kassa/backup.sh. Dumps the database to /opt/backups and keeps the newest 14
# of each kind. These backups live on the same disk as the database: copy them elsewhere too.
set -euo pipefail
umask 077

kind="${1:-nightly}"
dir=/opt/backups/1kassa
mkdir -p "$dir"
file="$dir/$kind-$(date +%Y-%m-%d-%H%M%S).sql.gz"
docker exec 1kassa-db pg_dump -U kassa -d kassa | gzip > "$file.part"
mv "$file.part" "$file"
ls -1t "$dir/$kind-"*.sql.gz | tail -n +15 | xargs -r rm --
