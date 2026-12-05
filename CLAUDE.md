# Jinx Drums

Claudio's play-along app for drumming to YouTube songs, at
https://jinx.conforza.us. Fourth app on the Conforza server; stack and deploy
match SokkerLiga: Node 22 + Vite + React + SQLite (`node:sqlite`), no server
runtime dependencies.

## What it does

- Song library (search, status filter: Wish list / Learning / Ready, artist
  filter). Starter list of 47 songs copied from the old jinxdrums.zite.so site
  lives in `server/seed/songs.json`; it loads once into an empty database
  (`meta.seeded`), so songs deleted on purpose never come back.
- Song page: YouTube player (IFrame API, `src/components/Player.jsx`), Full
  song / Drumless switch, speed 50–100%, A–B loop, section markers per video
  version (click to jump).
- Notes per song: drum module kit number/name + settings, tab link + tab
  details (shown monospace for ASCII drum tabs), other notes, BPM, time
  signature, drum difficulty (1 Beginner, 2 Intermediate, 3 Advanced;
  filterable in the library).
- One-off changes to the live song list go in `server/seed/<name>.json` and
  are applied once on start by `applyLibraryUpdate` in `db.mjs` (meta flag).
  `library-2026-12` added 41 songs and set every difficulty.
  `library-2026-12b` (applied by `applySongUpdate`) swapped music videos for
  studio-audio uploads, fixed three wrong titles/artists, and filled tab
  links, hi-hat notes and TD-50X sound tips where empty. Keep `songs.json`
  in step so a fresh install matches. `library-2026-12e` added 14 Top Gun and Top Gun: Maverick soundtrack songs.
  `library-2026-12c` replaced ten picks that
  turned out to be live, re-recorded or music-video versions.
- Videos must be the studio album recording by the real band: no live
  albums (check a Topic track's album line), no covers or re-records, no
  music videos with a story intro. Fan "HQ audio" uploads of the album
  track are fine when no official one exists.
- Equal volume: `server/youtube.mjs` reads YouTube's loudness figure for each
  video (on save, and for any unmeasured song at start), `src/loudness.js`
  turns it into a player volume aimed at `TARGET_LKFS`. YouTube never turns a
  quiet video up, so the target sits below most songs. Admins trim per
  version (Level −/+); listeners have a master slider.
- Claudio's module is a Roland TD-50X. Sound tips use names from Roland's
  TD-50X Data List (Instrument List); they are AI suggestions he can edit.

## Sign-in

No sign-in of its own. The Conforza front door signs people in; Caddy checks
every request (`import conforza_auth jinx`) and passes `X-Conforza-User-*`
headers, read in `server/identity.mjs`. Front-door administrators can edit
(`canEdit`); anyone else let in can only read. The API must stay bound to
127.0.0.1. Locally, `JINX_DEV_USER=you@example.com` stands in (as an
administrator).

## Run locally

    npm install
    JINX_DEV_USER=dev@example.com npm run server   # API on 5180
    npm run dev                                    # UI on 5179
    npm test

## Server

VPS `root@2.25.65.188`. Code `/srv/jinxdrums`, DB
`/var/lib/jinxdrums/jinxdrums.db`, user/unit `jinxdrums`, port 8790, Caddy
block `deploy/jinxdrums.caddy` → `/etc/caddy/sites/`. Nightly backup to
`/var/backups/jinxdrums` (cron `/etc/cron.d/jinxdrums-backup`).

First time only: sync the code, then `deploy/setup.sh` on the server.
Every deploy: bump `src/version.js`, then `./deploy/ship.sh "message"` from
the Mac. `/api/health` is open; everything else needs a front-door sign-in.

## Conventions

- Error messages from the server are shown to a person as-is.
- New columns go in `ADDED_COLUMNS` in `server/db.mjs`.
