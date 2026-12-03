#!/usr/bin/env bash
# Back up the Jinx Drums database with a consistent snapshot of the live file.
set -euo pipefail

DB=/var/lib/jinxdrums/jinxdrums.db
DEST=/var/backups/jinxdrums
KEEP=14

mkdir -p "$DEST"
STAMP=$(date +%Y%m%d-%H%M%S)

node --disable-warning=ExperimentalWarning -e "
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('$DB', { readOnly: true });
db.exec(\"VACUUM INTO '$DEST/jinxdrums-$STAMP.db'\");
"

gzip -f "$DEST/jinxdrums-$STAMP.db"

ls -1t "$DEST"/jinxdrums-*.db.gz 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm --

echo "Backed up to $DEST/jinxdrums-$STAMP.db.gz"
