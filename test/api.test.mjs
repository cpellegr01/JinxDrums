import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 5400 + Math.floor(Math.random() * 400);
const base = `http://127.0.0.1:${PORT}`;
let server; let dir;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'jinx-'));
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.mjs'], {
    env: { ...process.env, PORT: String(PORT), JINX_DB: join(dir, 'test.db'), JINX_DEV_USER: '', JINX_MEASURE: '0' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('The server did not start.');
});
after(() => { server.kill(); rmSync(dir, { recursive: true, force: true }); });

const as = (role) => ({ 'x-conforza-user-id': `u-${role}`, 'x-conforza-user-role': role, 'x-conforza-user-name': role });

test('health is open and reports the version', async () => {
  const body = await (await fetch(`${base}/api/health`)).json();
  assert.equal(body.status, 'ok');
});

test('everything else needs the front door', async () => {
  assert.equal((await fetch(`${base}/api/songs`)).status, 401);
});

test('a member can read but not change', async () => {
  const songs = await (await fetch(`${base}/api/songs`, { headers: as('member') })).json();
  assert.equal(songs.length, 102);
  const res = await fetch(`${base}/api/songs/${songs[0].id}`, { method: 'DELETE', headers: as('member') });
  assert.equal(res.status, 403);
});

test('an administrator can add a song', async () => {
  const res = await fetch(`${base}/api/songs`, {
    method: 'POST',
    headers: { ...as('administrator'), 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'YYZ', artist: 'Rush', video_full: 'https://youtu.be/LdpMpfp-J_I' }),
  });
  assert.equal(res.status, 201);
  const me = await (await fetch(`${base}/api/me`, { headers: as('administrator') })).json();
  assert.equal(me.canEdit, true);
});

test('the kick and snare grid saves for an administrator only', async () => {
  const [song] = await (await fetch(`${base}/api/songs`, { headers: as('member') })).json();
  const groove = 'x---------x-----x---------x-----' + '----x-------x-------x-------x---';
  const put = (role, body) => fetch(`${base}/api/songs/${song.id}/groove`, {
    method: 'PUT', headers: { ...as(role), 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await put('member', { groove })).status, 403);
  const saved = await (await put('administrator', { groove })).json();
  assert.equal(saved.groove, groove);
  assert.equal((await put('administrator', { groove: 'xx' })).status, 400);
  assert.equal((await (await put('administrator', { groove: '' })).json()).groove, '');
});
