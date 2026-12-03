import { useEffect, useState } from 'react';
import { getSong, createSong, updateSong, deleteSong } from '../api.js';
import { href, go } from '../router.js';
import { thumb } from '../format.js';
import Breadcrumbs from '../components/Breadcrumbs.jsx';

const BLANK = {
  title: '', artist: '', video_full: '', video_drumless: '', bpm: '', time_signature: '', status: 'learning',
  difficulty: '', kit_number: '', kit_name: '', tab_url: '', module_notes: '', tab_notes: '', general_notes: '',
  hihat: '', kick: '', sound_kick: '', sound_snare: '', sound_crash: '',
};

/* The id part of a pasted link, for the preview only; the server does the
 * real check. */
const previewId = (v) => {
  const s = String(v ?? '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  return s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/)?.[1] ?? null;
};

export default function SongEditor({ id }) {
  const [form, setForm] = useState(id ? null : BLANK);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) { setForm(BLANK); return; }
    getSong(id).then((s) => setForm(Object.fromEntries(Object.keys(BLANK).map((k) => [k, s[k] ?? ''])))).catch((e) => setError(e.message));
  }, [id]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const saved = id ? await updateSong(id, form) : await createSong(form);
      go('song', saved.id);
    } catch (err) {
      setError(err.message);
      window.scrollTo(0, 0);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${form.title}" and its notes? This cannot be undone.`)) return;
    try { await deleteSong(id); go('library'); } catch (err) { setError(err.message); }
  };

  if (!form) return error ? <div className="notice error">{error}</div> : <div className="loading">Loading…</div>;

  const full = previewId(form.video_full);
  const drumless = previewId(form.video_drumless);

  return (
    <form className="editor" onSubmit={save}>
      <Breadcrumbs items={id
        ? [{ label: form.artist, href: href('library', null, { artist: form.artist }) }, { label: form.title, href: href('song', id) }, { label: 'Edit' }]
        : [{ label: 'Add a song' }]} />
      <h1>{id ? `Edit ${form.title || 'song'}` : 'Add a song'}</h1>
      {error && <div className="notice error">{error}</div>}

      <fieldset>
        <legend>Song</legend>
        <div className="row">
          <label>Title<input required value={form.title} onChange={set('title')} maxLength={200} /></label>
          <label>Artist<input required value={form.artist} onChange={set('artist')} maxLength={200} /></label>
        </div>
        <div className="row four">
          <label>Status
            <select value={form.status} onChange={set('status')}>
              <option value="wishlist">Wish list</option>
              <option value="learning">Learning</option>
              <option value="ready">Ready</option>
            </select>
          </label>
          <label>BPM<input inputMode="numeric" value={form.bpm} onChange={set('bpm')} placeholder="120" /></label>
          <label>Time signature<input value={form.time_signature} onChange={set('time_signature')} placeholder="4/4" maxLength={10} /></label>
          <label>Drum difficulty
            <select value={form.difficulty} onChange={set('difficulty')}>
              <option value="">Not set</option>
              <option value="1">Beginner</option>
              <option value="2">Intermediate</option>
              <option value="3">Advanced</option>
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>YouTube videos</legend>
        <p className="hint">Paste the YouTube link. The drumless version is optional.</p>
        <div className="row">
          <label>Full song
            <input value={form.video_full} onChange={set('video_full')} placeholder="https://www.youtube.com/watch?v=…" />
            {full && <img className="preview" src={thumb(full)} alt="" />}
          </label>
          <label>Drumless version
            <input value={form.video_drumless} onChange={set('video_drumless')} placeholder="https://youtu.be/…" />
            {drumless && <img className="preview" src={thumb(drumless)} alt="" />}
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Drum module</legend>
        <div className="row">
          <label>Kit number<input value={form.kit_number} onChange={set('kit_number')} placeholder="e.g. 042 or User 12" maxLength={40} /></label>
          <label>Kit name<input value={form.kit_name} onChange={set('kit_name')} placeholder="e.g. Rock Arena" maxLength={100} /></label>
        </div>
        <div className="row three">
          <label>Kick sound<input value={form.sound_kick} onChange={set('sound_kick')} placeholder="e.g. 7 Big K" maxLength={200} /></label>
          <label>Snare sound<input value={form.sound_snare} onChange={set('sound_snare')} placeholder="e.g. 123 Rock S" maxLength={200} /></label>
          <label>Crash sound<input value={form.sound_crash} onChange={set('sound_crash')} placeholder="e.g. 346 Rock16Cr" maxLength={200} /></label>
        </div>
        <label>Module settings
          <textarea rows={6} value={form.module_notes} onChange={set('module_notes')}
            placeholder={'Snare: tuning +2, muffle 1\nRide: swap to Bright Ride\nClick: 116, 1 bar count-in'} />
        </label>
      </fieldset>

      <fieldset>
        <legend>From the drum tab</legend>
        <label>Link to the tab<input value={form.tab_url} onChange={set('tab_url')} placeholder="https://www.songsterr.com/…" /></label>
        <label>Hi-hat<input value={form.hihat} onChange={set('hihat')} placeholder="e.g. Steady 8ths, open on the &amp; of 4 in the chorus" maxLength={500} /></label>
        <label>Kick pattern<input value={form.kick} onChange={set('kick')} placeholder="Kicks on each beat, e.g. 1-0-2-0" maxLength={200} /></label>
        <label>Tab details
          <textarea className="mono" rows={10} value={form.tab_notes} onChange={set('tab_notes')}
            placeholder={'Intro: 4 bars hats only\nVerse groove:\nHH |x-x-x-x-x-x-x-x-|\nSD |----o-------o---|\nBD |o-------o-o-----|'} />
        </label>
      </fieldset>

      <fieldset>
        <legend>Other notes</legend>
        <textarea rows={6} value={form.general_notes} onChange={set('general_notes')} placeholder="Anything else worth remembering" aria-label="Other notes" />
      </fieldset>

      <div className="actions">
        <button className="btn" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        <a className="btn ghost" href={id ? href('song', id) : href('library')}>Cancel</a>
        {id && <button type="button" className="btn danger" onClick={remove}>Delete song</button>}
      </div>
    </form>
  );
}
