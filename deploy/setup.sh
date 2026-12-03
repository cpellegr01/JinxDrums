#!/usr/bin/env bash
# One-time server setup for Jinx Drums. Run as root on the server after the
# first sync to /srv/jinxdrums:
#
#   ssh root@2.25.65.188 'bash /srv/jinxdrums/deploy/setup.sh'
#
# Creates the service user and data folder, installs the systemd unit, the
# Caddy site block and the nightly backup. Safe to re-run.
set -euo pipefail

APP_DIR=/srv/jinxdrums

id jinxdrums >/dev/null 2>&1 || useradd --system --home /var/lib/jinxdrums --shell /usr/sbin/nologin jinxdrums
mkdir -p /var/lib/jinxdrums
chown jinxdrums:jinxdrums /var/lib/jinxdrums
chmod 750 /var/lib/jinxdrums

install -m 644 "$APP_DIR/deploy/jinxdrums.service" /etc/systemd/system/jinxdrums.service
systemctl daemon-reload
systemctl enable jinxdrums >/dev/null

install -m 644 "$APP_DIR/deploy/jinxdrums.caddy" /etc/caddy/sites/jinxdrums.caddy
# Not `caddy validate` as root: it creates root-owned log files and Caddy
# then fails to start. A reload with a bad file keeps the old config running.
systemctl reload caddy

install -m 755 "$APP_DIR/deploy/backup.sh" /usr/local/bin/jinxdrums-backup
echo "30 3 * * * root /usr/local/bin/jinxdrums-backup >/dev/null 2>&1" > /etc/cron.d/jinxdrums-backup

echo "Set up. Now run deploy/on-server.sh (ship.sh does it for you)."
