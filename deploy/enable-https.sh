#!/usr/bin/env bash
# Run from your computer once the 1kassa.uz and www.1kassa.uz A records point at the server:
#
#   deploy/enable-https.sh root@<server>
set -euo pipefail
host="${1:?usage: deploy/enable-https.sh user@server}"
ssh -t "$host" 'certbot --nginx -d 1kassa.uz -d www.1kassa.uz --redirect'
