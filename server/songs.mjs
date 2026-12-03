/* Songs and their markers. Every message thrown here is shown to a person
 * as-is, so it is written for them. */

import { ValidationError } from './db.mjs';

const STATUSES = ['wishlist', 'learning', 'ready'];
const now = () => new Date().toISOString();

/* Accepts a bare video id or any common YouTube link: watch?v=, youtu.be/,
 * /embed/, /shorts/, /live/, music.youtube.com. Returns null for blank. */
export function youtubeId(input) {
  const value = String(input ?? '').trim();
  if (!value) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    throw new ValidationError(`"${value}" is not a YouTube link.`);
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/)?.[1] ?? null;
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw new ValidationError(`"${value}" is not a YouTube link.`);
  return id;
}

const text = (v, max, label) => {
  const s = String(v ?? '').trim();
  if (s.length > max) throw new ValidationError(`${label} is too long (${max} characters at most).`);
  return s;
};

const optionalInt = (v, label, min, max) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new ValidationError(`${label} must be a whole number from ${min} to ${max}.`);
  return n;
};

const optionalUrl = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error();
    return u.toString();
  } catch {
    throw new ValidationError('The tab link is not a web address.');
  }
};

function clean(body) {
  const title = text(body.title, 200, 'The title');
  const artist = text(body.artist, 200, 'The artist');
  if (!title) throw new ValidationError('Every song needs a title.');
  if (!artist) throw new ValidationError('Every song needs an artist.');
  const status = body.status ?? 'learning';
  if (!STATUSES.includes(status)) throw new ValidationError('Pick a status: Wish list, Learning or Ready.');
  return {
    title,
    artist,
    video_full: youtubeId(body.video_full),
    video_drumless: youtubeId(body.video_drumless),
    bpm: optionalInt(body.bpm, 'BPM', 20, 400),
    time_signature: text(body.time_signature, 10, 'The time signature') || null,
    status,
    difficulty: difficulty(body.difficulty),
    kit_number: text(body.kit_number, 40, 'The kit number') || null,
    kit_name: text(body.kit_name, 100, 'The kit name') || null,
    tab_url: optionalUrl(body.tab_url),
    module_notes: text(body.module_notes, 20000, 'Module notes'),
    tab_notes: text(body.tab_notes, 50000, 'Tab notes'),
    general_notes: text(body.general_notes, 20000, 'Notes'),
    hihat: text(body.hihat, 500, 'The hi-hat note'),
    kick: text(body.kick, 200, 'The kick pattern'),
    sound_kick: text(body.sound_kick, 200, 'The kick sound'),
    sound_snare: text(body.sound_snare, 200, 'The snare sound'),
    sound_crash: text(body.sound_crash, 200, 'The crash sound'),
  };
}

/* Drum difficulty: 1 Beginner, 2 Intermediate, 3 Advanced. */
export const DIFFICULTIES = { 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced' };
function difficulty(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!DIFFICULTIES[n]) throw new ValidationError('Pick a difficulty: Beginner, Intermediate or Advanced.');
  return n;
}

const FIELDS = ['title', 'artist', 'video_full', 'video_drumless', 'bpm', 'time_signature', 'status', 'difficulty',
  'kit_number', 'kit_name', 'tab_url', 'module_notes', 'tab_notes', 'general_notes',
  'hihat', 'kick', 'sound_kick', 'sound_snare', 'sound_crash'];

export function listSongs(db) {
  return db.prepare(`SELECT s.id, s.title, s.artist, s.video_full, s.video_drumless, s.bpm, s.status, s.difficulty,
      s.kit_number, s.kit_name, s.updated_at,
      (s.module_notes <> '' OR s.tab_notes <> '' OR s.general_notes <> '' OR s.kit_number IS NOT NULL OR s.kit_name IS NOT NULL) AS has_notes
    FROM songs s ORDER BY s.artist COLLATE NOCASE, s.title COLLATE NOCASE`).all()
    .map((s) => ({ ...s, has_notes: !!s.has_notes }));
}

export function getSong(db, id) {
  const song = db.prepare('SELECT * FROM songs WHERE id = ?').get(Number(id));
  if (!song) return null;
  song.markers = db.prepare('SELECT id, version, seconds, label FROM markers WHERE song_id = ? ORDER BY version, seconds')
    .all(song.id);
  return song;
}

export function createSong(db, body, person) {
  const s = clean(body);
  const t = now();
  const { lastInsertRowid } = db.prepare(`INSERT INTO songs (${FIELDS.join(', ')}, created_at, updated_at, updated_by)
    VALUES (${FIELDS.map(() => '?').join(', ')}, ?, ?, ?)`)
    .run(...FIELDS.map((f) => s[f]), t, t, person?.display_name || person?.email || null);
  return getSong(db, lastInsertRowid);
}

export function updateSong(db, id, body, person) {
  const before = getSong(db, id);
  if (!before) throw new ValidationError('That song does not exist.', 404);
  const s = clean(body);
  /* A different video is a different recording: its loudness is unknown
   * until measured again, and a trim set for the old one no longer fits. */
  if (s.video_full !== before.video_full) {
    db.prepare('UPDATE songs SET full_loudness = NULL, full_gain_db = 0 WHERE id = ?').run(before.id);
  }
  if (s.video_drumless !== before.video_drumless) {
    db.prepare('UPDATE songs SET drumless_loudness = NULL, drumless_gain_db = 0 WHERE id = ?').run(before.id);
  }
  db.prepare(`UPDATE songs SET ${FIELDS.map((f) => `${f} = ?`).join(', ')}, updated_at = ?, updated_by = ? WHERE id = ?`)
    .run(...FIELDS.map((f) => s[f]), now(), person?.display_name || person?.email || null, Number(id));
  return getSong(db, id);
}

export function deleteSong(db, id) {
  const { changes } = db.prepare('DELETE FROM songs WHERE id = ?').run(Number(id));
  if (!changes) throw new ValidationError('That song does not exist.', 404);
}

export function addMarker(db, songId, body) {
  if (!getSong(db, songId)) throw new ValidationError('That song does not exist.', 404);
  const label = text(body.label, 80, 'The marker name');
  if (!label) throw new ValidationError('Give the marker a name, like "Chorus" or "Solo".');
  const seconds = Number(body.seconds);
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 6 * 3600) throw new ValidationError('The marker time is not valid.');
  const version = body.version === 'drumless' ? 'drumless' : 'full';
  db.prepare('INSERT INTO markers (song_id, version, seconds, label) VALUES (?, ?, ?, ?)')
    .run(Number(songId), version, Math.round(seconds * 10) / 10, label);
  return getSong(db, songId);
}

export function deleteMarker(db, songId, markerId) {
  const { changes } = db.prepare('DELETE FROM markers WHERE id = ? AND song_id = ?').run(Number(markerId), Number(songId));
  if (!changes) throw new ValidationError('That marker does not exist.', 404);
  return getSong(db, songId);
}

/* Songs with a video whose loudness has not been measured yet. */
export function unmeasured(db) {
  return db.prepare(`SELECT id, video_full, video_drumless,
      (video_full IS NOT NULL AND full_loudness IS NULL) AS need_full,
      (video_drumless IS NOT NULL AND drumless_loudness IS NULL) AS need_drumless
    FROM songs
    WHERE (video_full IS NOT NULL AND full_loudness IS NULL)
       OR (video_drumless IS NOT NULL AND drumless_loudness IS NULL)`).all();
}

/* Records a measurement, but only if the song still holds that video. */
export function setLoudness(db, songId, version, videoId, lkfs) {
  const col = version === 'drumless' ? 'drumless' : 'full';
  db.prepare(`UPDATE songs SET ${col}_loudness = ? WHERE id = ? AND video_${col} = ?`).run(lkfs, Number(songId), videoId);
}

export function setGain(db, songId, body) {
  if (!getSong(db, songId)) throw new ValidationError('That song does not exist.', 404);
  const version = body.version === 'drumless' ? 'drumless' : 'full';
  const gain = Number(body.gainDb);
  if (!Number.isFinite(gain) || gain < -20 || gain > 20) throw new ValidationError('The volume trim must be between -20 and +20 dB.');
  db.prepare(`UPDATE songs SET ${version}_gain_db = ? WHERE id = ?`).run(Math.round(gain * 2) / 2, Number(songId));
  return getSong(db, songId);
}

/* The kick and snare grid: two bars of 16th notes per row, saved as one
 * 64-character string, the 32 kick cells then the 32 snare cells. */
export const GROOVE_CELLS = 64;
export function setGroove(db, songId, body) {
  if (!getSong(db, songId)) throw new ValidationError('That song does not exist.', 404);
  const groove = String(body?.groove ?? '');
  if (groove !== '' && !new RegExp(`^[x-]{${GROOVE_CELLS}}$`).test(groove)) {
    throw new ValidationError('The grid could not be saved. Reload the page and try again.');
  }
  db.prepare('UPDATE songs SET groove = ? WHERE id = ?').run(/x/.test(groove) ? groove : '', Number(songId));
  return getSong(db, songId);
}
