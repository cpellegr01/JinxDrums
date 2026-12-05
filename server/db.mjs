/* Database access for Jinx Drums. node:sqlite only, matching SAM and
 * SokkerLiga. The starter song list (server/seed/songs.json, copied from
 * the old Zite site) is loaded once, into an empty database. */

import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = join(HERE, '..', 'data', 'jinxdrums.db');

export class ValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/* [table, column, definition] for columns added after the first release. */
const ADDED_COLUMNS = [
  /* Loudness YouTube measured for each video, in LKFS (server/youtube.mjs). */
  ['songs', 'full_loudness', 'REAL'],
  ['songs', 'drumless_loudness', 'REAL'],
  /* Per-version volume trim in dB, set by an administrator by ear. */
  ['songs', 'full_gain_db', 'REAL NOT NULL DEFAULT 0'],
  ['songs', 'drumless_gain_db', 'REAL NOT NULL DEFAULT 0'],
  /* What the hi-hat plays, and which module sounds suit the song. Written
   * by AI to start with; an administrator can change them. */
  ['songs', 'hihat', "TEXT NOT NULL DEFAULT ''"],
  ['songs', 'sound_kick', "TEXT NOT NULL DEFAULT ''"],
  ['songs', 'sound_snare', "TEXT NOT NULL DEFAULT ''"],
  ['songs', 'sound_crash', "TEXT NOT NULL DEFAULT ''"],
  /* Kicks on each beat of the bar, e.g. 1-0-2-0. AI to start with. */
  ['songs', 'kick', "TEXT NOT NULL DEFAULT ''"],
  /* Two bars of 16ths: 32 kick cells then 32 snare cells, 'x' or '-'. */
  ['songs', 'groove', "TEXT NOT NULL DEFAULT ''"],
];

export function openDatabase(path = DEFAULT_DB_PATH, { seed = true } = {}) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(readFileSync(join(HERE, 'schema.sql'), 'utf8'));
  for (const [table, column, definition] of ADDED_COLUMNS) {
    const has = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
    if (!has) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
  if (seed) {
    seedSongs(db);
    applyLibraryUpdate(db, 'library-2026-12');
    applySongUpdate(db, 'library-2026-12b');
    applySongUpdate(db, 'library-2026-12c'); // live and fake uploads swapped for album recordings
    applySongUpdate(db, 'library-2026-12d'); // kick pattern for every song
    applySongUpdate(db, 'library-2026-12e'); // Top Gun and Top Gun: Maverick soundtracks
  }
  return db;
}

/* A one-off update, applied once (meta flag), in three parts:
 * - add: new songs, never added twice (matched on title and artist).
 * - videos: replaces a song's full-song video only while it still holds the
 *   `old` id it was seeded with, so a video an administrator has since chosen
 *   is left alone. Loudness comes with it.
 * - renames: corrects a title or artist, matched on both, ignoring case.
 * - notes: tab link, hi-hat and module sound suggestions, matched on title.
 *   Each is filled in only where the field is still empty. */
function applySongUpdate(db, name) {
  if (db.prepare('SELECT 1 FROM meta WHERE key = ?').get(name)) return;
  const update = JSON.parse(readFileSync(join(HERE, 'seed', `${name}.json`), 'utf8'));
  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    const exists = db.prepare('SELECT 1 FROM songs WHERE lower(title) = lower(?) AND lower(artist) = lower(?)');
    const insert = db.prepare(`INSERT INTO songs (title, artist, video_full, video_drumless, difficulty, full_loudness, drumless_loudness, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const s of update.add ?? []) {
      if (!exists.get(s.title, s.artist)) insert.run(s.title, s.artist, s.video_full, s.video_drumless ?? null, s.difficulty ?? null,
        s.full_loudness ?? null, s.drumless_loudness ?? null, now, now);
    }
    const swap = db.prepare(`UPDATE songs SET video_full = ?, full_loudness = ? WHERE video_full = ?`);
    const full = db.prepare(`UPDATE songs SET full_loudness = ? WHERE video_full = ?`);
    const drumless = db.prepare(`UPDATE songs SET drumless_loudness = ? WHERE video_drumless = ?`);
    for (const v of update.videos ?? []) {
      if (v.old && v.old !== v.video_full) swap.run(v.video_full, v.full_loudness ?? null, v.old);
      full.run(v.full_loudness ?? null, v.video_full); // a fresh install already has the new id
      if (v.video_drumless && v.drumless_loudness != null) drumless.run(v.drumless_loudness, v.video_drumless);
    }
    const rename = db.prepare(`UPDATE songs SET title = ?, artist = ?
      WHERE lower(title) = lower(?) AND lower(artist) = lower(?)`);
    for (const r of update.renames ?? []) rename.run(r.new_title, r.new_artist, r.title, r.artist);
    for (const field of ['tab_url', 'hihat', 'kick', 'sound_kick', 'sound_snare', 'sound_crash']) {
      const fill = db.prepare(`UPDATE songs SET ${field} = ?
        WHERE lower(title) = lower(?) AND (${field} IS NULL OR ${field} = '')`);
      for (const n of update.notes ?? []) if (n[field]) fill.run(n[field], n.title);
    }
    db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run(name, now);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/* A one-off change to the song list, applied once (meta flag). Titles are
 * matched without regard to letter case, which also fixes the case of the
 * title. Difficulty is set only where none has been chosen yet, and a song
 * already in the library is never added twice. */
function applyLibraryUpdate(db, name) {
  if (db.prepare('SELECT 1 FROM meta WHERE key = ?').get(name)) return;
  const update = JSON.parse(readFileSync(join(HERE, 'seed', `${name}.json`), 'utf8'));
  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    const setLevel = db.prepare(`UPDATE songs SET title = ?, difficulty = ?
      WHERE lower(title) = lower(?) AND difficulty IS NULL`);
    for (const d of update.difficulty) setLevel.run(d.title, d.difficulty, d.title);
    const exists = db.prepare('SELECT 1 FROM songs WHERE lower(title) = lower(?) AND lower(artist) = lower(?)');
    const insert = db.prepare(`INSERT INTO songs (title, artist, video_full, video_drumless, difficulty, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
    for (const s of update.add) {
      if (!exists.get(s.title, s.artist)) insert.run(s.title, s.artist, s.video_full, s.video_drumless ?? null, s.difficulty, now, now);
    }
    db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run(name, now);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/* Runs once: the meta flag stops a song deleted on purpose coming back. */
function seedSongs(db) {
  if (db.prepare("SELECT 1 FROM meta WHERE key = 'seeded'").get()) return;
  const songs = JSON.parse(readFileSync(join(HERE, 'seed', 'songs.json'), 'utf8'));
  const now = new Date().toISOString();
  const insert = db.prepare(`INSERT INTO songs (title, artist, video_full, video_drumless, difficulty, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  db.exec('BEGIN');
  try {
    if (!db.prepare('SELECT 1 FROM songs LIMIT 1').get()) {
      for (const s of songs) insert.run(s.title, s.artist, s.video_full, s.video_drumless ?? null, s.difficulty ?? null, now, now);
    }
    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', ?)").run(now);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
