import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/db.mjs';
import { youtubeId, listSongs, getSong, createSong, updateSong, deleteSong, addMarker, deleteMarker } from '../server/songs.mjs';
import { identityFrom, canEdit } from '../server/identity.mjs';

const admin = { id: 'u1', display_name: 'Claudio', role_key: 'administrator' };

describe('YouTube links', () => {
  test('reads the id from every common link shape', () => {
    for (const link of [
      'wLoWd2KyUro',
      'https://www.youtube.com/watch?v=wLoWd2KyUro&t=42s',
      'youtube.com/watch?v=wLoWd2KyUro',
      'https://youtu.be/wLoWd2KyUro?si=abc',
      'https://www.youtube.com/embed/wLoWd2KyUro',
      'https://m.youtube.com/watch?v=wLoWd2KyUro',
      'https://music.youtube.com/watch?v=wLoWd2KyUro',
      'https://www.youtube.com/shorts/wLoWd2KyUro',
      'https://www.youtube.com/live/wLoWd2KyUro',
    ]) assert.equal(youtubeId(link), 'wLoWd2KyUro', link);
  });
  test('blank is no video', () => assert.equal(youtubeId('  '), null));
  test('anything else is refused with a readable message', () => {
    assert.throws(() => youtubeId('https://vimeo.com/123'), /not a YouTube link/);
    assert.throws(() => youtubeId('hello there'), /not a YouTube link/);
  });
});

describe('Songs', () => {
  test('the starter list loads once into a new database', () => {
    const db = openDatabase(':memory:');
    const songs = listSongs(db);
    assert.equal(songs.length, 102);
    assert.ok(songs.every((s) => s.difficulty >= 1 && s.difficulty <= 3));
    const shoot = songs.find((s) => s.title === 'Shoot to Thrill');
    assert.equal(shoot.video_drumless, 'Qf3IetHh11Q');
  });

  test('create, edit and read back notes', () => {
    const db = openDatabase(':memory:', { seed: false });
    const song = createSong(db, {
      title: ' Tom Sawyer ', artist: 'Rush', video_full: 'https://youtu.be/auLBLk4ibAk', bpm: '88',
      status: 'learning', kit_number: '012', module_notes: 'Ride: Bright', tab_notes: 'HH |x-x-|',
    }, admin);
    assert.equal(song.title, 'Tom Sawyer');
    assert.equal(song.video_full, 'auLBLk4ibAk');
    assert.equal(song.bpm, 88);
    assert.equal(song.updated_by, 'Claudio');
    const edited = updateSong(db, song.id, { ...song, difficulty: 3, tab_url: 'songsterr.com/a/b' }, admin);
    assert.equal(edited.difficulty, 3);
    assert.equal(edited.tab_url, 'https://songsterr.com/a/b');
    assert.equal(listSongs(db)[0].has_notes, true);
  });

  test('bad input is refused with a message a person can act on', () => {
    const db = openDatabase(':memory:', { seed: false });
    assert.throws(() => createSong(db, { title: '', artist: 'X' }), /needs a title/);
    assert.throws(() => createSong(db, { title: 'X', artist: 'Y', bpm: 'fast' }), /BPM must be a whole number/);
    assert.throws(() => createSong(db, { title: 'X', artist: 'Y', status: 'maybe' }), /Pick a status/);
    assert.throws(() => updateSong(db, 999, { title: 'X', artist: 'Y' }), /does not exist/);
  });

  test('markers sort by time and go with the song', () => {
    const db = openDatabase(':memory:', { seed: false });
    const song = createSong(db, { title: 'A', artist: 'B' }, admin);
    addMarker(db, song.id, { label: 'Solo', seconds: 120.37 });
    const withTwo = addMarker(db, song.id, { label: 'Chorus', seconds: 45, version: 'drumless' });
    assert.deepEqual(withTwo.markers.map((m) => [m.version, m.seconds, m.label]), [['drumless', 45, 'Chorus'], ['full', 120.4, 'Solo']]);
    assert.throws(() => addMarker(db, song.id, { label: '', seconds: 3 }), /Give the marker a name/);
    assert.equal(deleteMarker(db, song.id, withTwo.markers[0].id).markers.length, 1);
    deleteSong(db, song.id);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM markers').get().n, 0);
  });
});

describe('Who can edit', () => {
  test('front-door administrators edit, everyone else reads', () => {
    assert.equal(canEdit(identityFrom({ 'x-conforza-user-id': 'u1', 'x-conforza-user-role': 'administrator' }, undefined)), true);
    assert.equal(canEdit(identityFrom({ 'x-conforza-user-id': 'u2', 'x-conforza-user-role': 'member' }, undefined)), false);
    assert.equal(identityFrom({}, undefined), null);
  });
});

test('a deleted starter song does not come back on restart', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'jinx-seed-'));
  const file = join(dir, 'x.db');
  const db = openDatabase(file);
  for (const s of listSongs(db)) deleteSong(db, s.id);
  db.close();
  assert.equal(listSongs(openDatabase(file)).length, 0);
  rmSync(dir, { recursive: true, force: true });
});

test('the December library update reaches a library made before it', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'jinx-upd-'));
  const file = join(dir, 'x.db');
  const old = openDatabase(file, { seed: false });
  const t = new Date().toISOString();
  const add = old.prepare('INSERT INTO songs (title, artist, difficulty, created_at, updated_at) VALUES (?, ?, ?, ?, ?)');
  add.run('Kickstart my Heart', 'Motley Crue', null, t, t);
  add.run('Hysteria', 'Def Leppard', 3, t, t); // chosen by hand: must stay
  add.run('Tom Sawyer', 'Rush', null, t, t); // already there: not added twice
  old.prepare("INSERT INTO meta (key, value) VALUES ('seeded', ?)").run(t);
  old.close();

  const db = openDatabase(file);
  const byTitle = Object.fromEntries(listSongs(db).map((s) => [s.title, s]));
  assert.equal(byTitle['Kickstart My Heart'].difficulty, 3);
  assert.equal(byTitle.Hysteria.difficulty, 3);
  assert.equal(listSongs(db).filter((s) => s.title === 'Tom Sawyer').length, 1);
  assert.equal(byTitle['Everlong'].video_drumless, '1BSds19RmVc');
  assert.equal(listSongs(db).length, 3 + 40 + 14);
  db.close();
  assert.equal(listSongs(openDatabase(file)).length, 57);
  rmSync(dir, { recursive: true, force: true });
});

test('difficulty is Beginner, Intermediate or Advanced', () => {
  const db = openDatabase(':memory:', { seed: false });
  assert.throws(() => createSong(db, { title: 'X', artist: 'Y', difficulty: 4 }), /Pick a difficulty/);
  assert.equal(createSong(db, { title: 'X', artist: 'Y', difficulty: '2' }).difficulty, 2);
});

test('the song-version update swaps only untouched videos and fills only empty notes', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'jinx-vid-'));
  const file = join(dir, 'x.db');
  const old = openDatabase(file, { seed: false });
  const t = new Date().toISOString();
  const add = old.prepare(`INSERT INTO songs (title, artist, video_full, tab_url, difficulty, created_at, updated_at)
    VALUES (?, ?, ?, ?, 2, ?, ?)`);
  add.run('Back in Black', 'AC/DC', 'kYzbBPzyWrc', null, t, t); // seeded video: swapped
  add.run('Hells Bells', 'AC/DC', 'aaaaaaaaaaa', 'https://example.com/mine', t, t); // chosen by hand: kept
  add.run('Let It Slide', 'Goo Goo Dolls', 'yP4qdefD2To', null, t, t); // wrong title: renamed
  for (const key of ['seeded', 'library-2026-12']) old.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run(key, t);
  old.close();

  const db = openDatabase(file);
  const byTitle = Object.fromEntries(listSongs(db).map((s) => [s.title, getSong(db, s.id)]));
  assert.equal(byTitle['Back in Black'].video_full, 'EBcW4KRXo94');
  assert.equal(typeof byTitle['Back in Black'].full_loudness, 'number');
  assert.match(byTitle['Back in Black'].tab_url, /songsterr\.com/);
  assert.ok(byTitle['Back in Black'].hihat);
  assert.ok(byTitle['Back in Black'].sound_kick);
  assert.equal(byTitle['Hells Bells'].video_full, 'aaaaaaaaaaa');
  assert.equal(byTitle['Hells Bells'].tab_url, 'https://example.com/mine');
  assert.equal(byTitle.Slide.artist, 'Goo Goo Dolls');
  assert.equal(byTitle.Slide.video_full, 'dRP6I6dy_V4');
  db.close();
  rmSync(dir, { recursive: true, force: true });
});
