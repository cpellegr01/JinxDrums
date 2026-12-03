/* Jinx Drums API server. node:http and node:sqlite only.
 *
 * Sign-in is the Conforza front door's job (server/identity.mjs). Anyone the
 * front door lets in can browse and play; only administrators can change
 * songs, notes and markers. */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, ValidationError } from './db.mjs';
import { identityFrom, recordVisit, canEdit } from './identity.mjs';
import {
  listSongs, getSong, createSong, updateSong, deleteSong, addMarker, deleteMarker, unmeasured, setLoudness, setGain, setGroove,
} from './songs.mjs';
import { fetchLoudness } from './youtube.mjs';
import { VERSION } from '../src/version.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = join(HERE, '..', 'dist');
const PORT = Number(process.env.PORT ?? 5180);
/* Loopback only: the identity headers are trusted because only Caddy can
 * reach this port. */
const HOST = process.env.HOST ?? '127.0.0.1';
const FRONT_DOOR_URL = process.env.CONFORZA_URL ?? 'https://conforza.us';

const db = openDatabase(process.env.JINX_DB ?? undefined);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

const send = (res, status, body) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  res.end(payload);
};

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 200_000) throw new ValidationError('That request is too large.', 413);
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ValidationError('The request body is not valid JSON.');
  }
}

async function handleApi(req, res, url) {
  const path = url.pathname;
  const method = req.method;

  if (path === '/api/health' && method === 'GET') return send(res, 200, { status: 'ok', version: VERSION });

  const person = identityFrom(req.headers);
  if (!person) return send(res, 401, { error: 'Please sign in.' });
  recordVisit(db, person);

  if (method !== 'GET' && !canEdit(person)) {
    return send(res, 403, { error: 'Only an administrator can change songs and notes.' });
  }

  if (path === '/api/me' && method === 'GET') {
    return send(res, 200, { user: person, canEdit: canEdit(person), frontDoor: FRONT_DOOR_URL, version: VERSION });
  }

  if (path === '/api/songs' && method === 'GET') return send(res, 200, listSongs(db));
  if (path === '/api/songs' && method === 'POST') {
    const song = createSong(db, await readJson(req), person);
    await measureSong(song.id);
    return send(res, 201, getSong(db, song.id));
  }

  let m = path.match(/^\/api\/songs\/(\d+)$/);
  if (m && method === 'GET') {
    const song = getSong(db, m[1]);
    return song ? send(res, 200, song) : send(res, 404, { error: 'That song does not exist.' });
  }
  if (m && method === 'PUT') {
    updateSong(db, m[1], await readJson(req), person);
    await measureSong(m[1]);
    return send(res, 200, getSong(db, m[1]));
  }
  if (m && method === 'DELETE') {
    deleteSong(db, m[1]);
    return send(res, 200, { ok: true });
  }

  m = path.match(/^\/api\/songs\/(\d+)\/gain$/);
  if (m && method === 'PUT') return send(res, 200, setGain(db, m[1], await readJson(req)));

  m = path.match(/^\/api\/songs\/(\d+)\/groove$/);
  if (m && method === 'PUT') return send(res, 200, setGroove(db, m[1], await readJson(req)));

  m = path.match(/^\/api\/songs\/(\d+)\/markers$/);
  if (m && method === 'POST') return send(res, 200, addMarker(db, m[1], await readJson(req)));
  m = path.match(/^\/api\/songs\/(\d+)\/markers\/(\d+)$/);
  if (m && method === 'DELETE') return send(res, 200, deleteMarker(db, m[1], m[2]));

  return send(res, 404, { error: 'No such endpoint.' });
}

/* Ask YouTube how loud a song's videos are, for any not yet measured. */
const MEASURE = process.env.JINX_MEASURE !== '0';
async function measureSong(id) {
  if (!MEASURE) return;
  const row = unmeasured(db).find((r) => r.id === Number(id));
  if (!row) return;
  if (row.need_full) setLoudness(db, row.id, 'full', row.video_full, await fetchLoudness(row.video_full));
  if (row.need_drumless) setLoudness(db, row.id, 'drumless', row.video_drumless, await fetchLoudness(row.video_drumless));
}

/* On start, fill in any loudness still missing, slowly, in the background.
 * Off when JINX_MEASURE=0 (the tests). */
async function measureMissing() {
  for (const row of unmeasured(db)) {
    await measureSong(row.id);
    await new Promise((r) => setTimeout(r, 1500));
  }
}

async function serveStatic(res, pathname) {
  if (!existsSync(DIST)) return send(res, 404, { error: 'The UI has not been built. Run npm run build, or npm run dev.' });
  const safe = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let file = join(DIST, safe === '/' ? 'index.html' : safe);
  if (!file.startsWith(DIST) || !existsSync(file)) file = join(DIST, 'index.html');
  const body = await readFile(file);
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(body);
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return await serveStatic(res, url.pathname);
  } catch (error) {
    if (error instanceof ValidationError) return send(res, error.status, { error: error.message });
    console.error(error);
    return send(res, 500, { error: 'Something went wrong on the server.' });
  }
}).listen(PORT, HOST, () => {
  console.log(`Jinx Drums API listening on http://${HOST}:${PORT}`);
  if (MEASURE) measureMissing().catch((e) => console.error('Loudness check failed:', e.message));
});
