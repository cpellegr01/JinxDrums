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
const ADDED_COLUMNS = [];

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
  }
  return db;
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
