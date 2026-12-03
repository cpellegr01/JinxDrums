#!/usr/bin/env bash
# Ship Jinx Drums: test, build, commit, push, deploy, verify.
#
#   ./deploy/ship.sh "Commit message"
#
# Run from the repo root on a development machine (the Mac). Stops at the
# first failure, so a broken build never reaches the server. The source is
# synced with rsync rather than pulled on the server, so the server needs no
# GitHub access — the SokkerLiga pattern.
set -euo pipefail

SERVER=${CONFORZA_SERVER:-root@2.25.65.188}
PORT=8790
MESSAGE=${1:-}

if [ -z "$MESSAGE" ]; then
  echo "Usage: ./deploy/ship.sh \"Commit message\"" >&2
  exit 1
fi

VERSION=$(node --input-type=module -e "import('./src/version.js').then(m => console.log(m.VERSION))")
echo "==> Shipping v$VERSION"

echo "==> Tests"
npm test

echo "==> Build"
npm run build

if [ -n "$(git status --porcelain)" ]; then
  echo "==> Committing"
  git add -A
  git commit -q -m "Jinx Drums v$VERSION — $MESSAGE"
fi

if git remote get-url origin >/dev/null 2>&1; then
  echo "==> Pushing"
  # This Mac has no GitHub sign-in over https; changes usually reach GitHub
  # from elsewhere and are pulled here. A failed push is reported, not fatal.
  git push -q origin main || echo "WARNING: push to GitHub failed; the deploy continues."
fi

echo "==> Syncing to the server"
rsync -az --delete --exclude node_modules/ --exclude dist/ --exclude data/ --exclude .git/ \
  ./ "$SERVER:/srv/jinxdrums/"

echo "==> Deploying"
ssh "$SERVER" 'bash /srv/jinxdrums/deploy/on-server.sh'

echo "==> Verifying the live version"
LIVE=$(ssh "$SERVER" "curl -fsS http://127.0.0.1:$PORT/api/health" | node -e "
  let s=''; process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).version));
")
if [ "$LIVE" != "$VERSION" ]; then
  echo "Deploy did not land: live reports $LIVE, expected $VERSION" >&2
  exit 1
fi
echo "Live version is $LIVE. Deployed."
