#!/usr/bin/env bash
# One-time server preparation, safe to run again. Run from your computer:
#
#   deploy/server-setup.sh root@<server>
set -euo pipefail
host="${1:?usage: deploy/server-setup.sh user@server}"
cd "$(dirname "$0")"

ssh "$host" 'mkdir -p /opt/apps/1kassa /opt/backups/1kassa && chmod 700 /opt/apps/1kassa /opt/backups/1kassa'
scp -q deploy.sh backup.sh "$host:/opt/apps/1kassa/"
scp -q nginx.conf "$host:/tmp/1kassa.nginx"

ssh "$host" 'bash -s' <<'REMOTE'
set -euo pipefail
cd /opt/apps/1kassa
chmod 700 deploy.sh backup.sh

# Secrets are made on the server and never leave it. An existing .env is left alone.
if [[ ! -f .env ]]; then
  ( umask 077
    printf 'POSTGRES_PASSWORD=%s\nSESSION_SECRET=%s\nCRON_SECRET=%s\n' \
      "$(openssl rand -hex 24)" "$(openssl rand -hex 32)" "$(openssl rand -hex 24)" > .env )
fi

# An existing site file is left alone: certbot edits it.
if [[ ! -f /etc/nginx/sites-available/1kassa.uz ]]; then
  cp /tmp/1kassa.nginx /etc/nginx/sites-available/1kassa.uz
  ln -sf /etc/nginx/sites-available/1kassa.uz /etc/nginx/sites-enabled/1kassa.uz
  nginx -t
  systemctl reload nginx
fi
rm -f /tmp/1kassa.nginx

cat > /etc/cron.d/1kassa <<'CRON'
# Delivery reminders every 5 minutes, debt reminders once a day at 09:00 Tashkent time (04:00 UTC),
# the owner's daily summary at 21:30 Tashkent time (16:30 UTC), database backup every night.
*/5 * * * * root . /opt/apps/1kassa/.env && printf 'header = "Authorization: Bearer \%s"\n' "$CRON_SECRET" | curl -fsS -m 60 -K - http://127.0.0.1:3200/api/cron/delivery-reminders >/dev/null
0 4 * * * root . /opt/apps/1kassa/.env && printf 'header = "Authorization: Bearer \%s"\n' "$CRON_SECRET" | curl -fsS -m 60 -K - http://127.0.0.1:3200/api/cron/debt-reminders >/dev/null
30 16 * * * root . /opt/apps/1kassa/.env && printf 'header = "Authorization: Bearer \%s"\n' "$CRON_SECRET" | curl -fsS -m 60 -K - http://127.0.0.1:3200/api/cron/daily-summary >/dev/null
30 21 * * * root /opt/apps/1kassa/backup.sh nightly
CRON
chmod 644 /etc/cron.d/1kassa
echo "Server is ready."
REMOTE
