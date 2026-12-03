-- Jinx Drums schema. Created on every start with IF NOT EXISTS; columns
-- added later go in ADDED_COLUMNS in db.mjs.

CREATE TABLE IF NOT EXISTS songs (
  id              INTEGER PRIMARY KEY,
  title           TEXT NOT NULL,
  artist          TEXT NOT NULL,
  video_full      TEXT,            -- YouTube video id of the full song
  video_drumless  TEXT,            -- YouTube video id of a drumless version
  bpm             INTEGER,
  time_signature  TEXT,
  status          TEXT NOT NULL DEFAULT 'learning'
                  CHECK (status IN ('wishlist', 'learning', 'ready')),
  difficulty      INTEGER CHECK (difficulty BETWEEN 1 AND 5),
  kit_number      TEXT,            -- drum module kit / preset number
  kit_name        TEXT,
  tab_url         TEXT,
  module_notes    TEXT NOT NULL DEFAULT '',
  tab_notes       TEXT NOT NULL DEFAULT '',
  general_notes   TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  updated_by      TEXT
);

-- Points in a video to jump to: "Chorus 1", "Solo", "Fill into bridge".
CREATE TABLE IF NOT EXISTS markers (
  id       INTEGER PRIMARY KEY,
  song_id  INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  version  TEXT NOT NULL DEFAULT 'full' CHECK (version IN ('full', 'drumless')),
  seconds  REAL NOT NULL CHECK (seconds >= 0),
  label    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS markers_song ON markers(song_id, version, seconds);

CREATE TABLE IF NOT EXISTS people (
  user_id       TEXT PRIMARY KEY,
  email         TEXT,
  display_name  TEXT,
  first_seen_at TEXT NOT NULL,
  last_seen_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);
