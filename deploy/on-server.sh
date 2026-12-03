#!/usr/bin/env bash
# Install, build and restart Jinx Drums. Run on the server, as root, after the
# source has been synced to /srv/jinxdrums (deploy/ship.sh does both).
# Safe to re-run: it leaves the database alone.
set -euo pipefail

APP_DIR=/srv/jinxdrums
cd "$APP_DIR"

echo "==> Installing dependencies and building the front end"
npm ci --silent
npm run build --silent

chown -R jinxdrums:jinxdrums "$APP_DIR"

echo "==> Restarting"
systemctl restart jinxdrums
sleep 1
systemctl is-active jinxdrums

echo "==> Version"
curl -fsS http://127.0.0.1:8790/api/health
echo
