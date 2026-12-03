import { useEffect, useRef, useState } from 'react';
import { getSong, addMarker, deleteMarker, setGain } from '../api.js';
import { href } from '../router.js';
import { STATUS_LABELS, DIFFICULTY_LABELS, clock } from '../format.js';
import Player from '../components/Player.jsx';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import GrooveGrid from '../components/GrooveGrid.jsx';
import { volumeFor } from '../loudness.js';

/* The listener's own master level, kept on this device. */
const MASTER_KEY = 'jinx.masterVolume';
const readMaster = () => {
  try { const v = Number(localStorage.getItem(MASTER_KEY)); return v >= 5 && v <= 100 ? v : 100; } catch { return 100; }
};

const SPEEDS = [0.5, 0.75, 0.85, 1];

export default function Song({ id, me }) {
  const [song, setSong] = useState(null);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState('full');
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState({ a: null, b: null, on: false });
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [master, setMaster] = useState(readMaster);
  const player = useRef(null);
  const loopRef = useRef(loop);
  loopRef.current = loop;

  useEffect(() => {
    setSong(null);
    getSong(id).then((s) => { setSong(s); setVersion(s.video_full ? 'full' : 'drumless'); }).catch((e) => setError(e.message));
  }, [id]);

  const onTime = (t) => {
    setTime(t);
    const { a, b, on } = loopRef.current;
    if (on && a !== null && b !== null && t >= b) player.current?.seek(a);
  };

  const switchVersion = (v) => {
    if (v === version) return;
    const at = player.current?.time() ?? 0;
    setVersion(v);
    player.current?.load(v === 'full' ? song.video_full : song.video_drumless, at);
    player.current?.setRate(speed);
    setLoop({ a: null, b: null, on: false });
  };

  const changeSpeed = (r) => { setSpeed(r); player.current?.setRate(r); };

  const setPoint = (key) => {
    const t = Math.round((player.current?.time() ?? 0) * 10) / 10;
    setLoop((l) => {
      const next = { ...l, [key]: t };
      if (next.a !== null && next.b !== null && next.b <= next.a) next[key === 'a' ? 'b' : 'a'] = null;
      next.on = next.a !== null && next.b !== null;
      return next;
    });
  };

  const saveMarker = async (e) => {
    e.preventDefault();
    if (!label.trim()) return;
    setBusy(true);
    try {
      setSong(await addMarker(song.id, { label, seconds: player.current?.time() ?? 0, version }));
      setLabel('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeMarker = async (markerId) => {
    try { setSong(await deleteMarker(song.id, markerId)); } catch (err) { setError(err.message); }
  };

  const changeMaster = (v) => {
    setMaster(v);
    try { localStorage.setItem(MASTER_KEY, String(v)); } catch { /* storage off */ }
  };

  const trim = async (delta) => {
    const key = version === 'full' ? 'full_gain_db' : 'drumless_gain_db';
    try { setSong(await setGain(song.id, { version, gainDb: (song[key] ?? 0) + delta })); } catch (err) { setError(err.message); }
  };

  if (error && !song) return <div className="notice error">{error}</div>;
  if (!song) return <div className="loading">Loading…</div>;

  const videoId = version === 'full' ? song.video_full : song.video_drumless;
  const loudness = version === 'full' ? song.full_loudness : song.drumless_loudness;
  const gainDb = (version === 'full' ? song.full_gain_db : song.drumless_gain_db) ?? 0;
  const songVolume = volumeFor(loudness, gainDb);
  const volume = Math.max(1, Math.round(songVolume * master / 100));
  const markers = song.markers.filter((m) => m.version === version);
  const hasSounds = song.sound_kick || song.sound_snare || song.sound_crash;
  const hasModule = song.kit_number || song.kit_name || song.module_notes || hasSounds;
  const hasTab = song.tab_url || song.tab_notes || song.hihat || song.kick;

  return (
    <article className="song">
      <Breadcrumbs items={[{ label: song.artist, href: href('library', null, { artist: song.artist }) }, { label: song.title }]} />
      <div className="song-head">
        <div>
          <h1>{song.title}</h1>
          <p className="artist">{song.artist}</p>
        </div>
        {me.canEdit && <a className="btn ghost" href={href('edit', song.id)}>Edit song &amp; notes</a>}
      </div>
      <div className="facts">
        <span className={`status ${song.status}`}>{STATUS_LABELS[song.status]}</span>
        {song.bpm && <span><b>{song.bpm}</b> BPM</span>}
        {song.time_signature && <span><b>{song.time_signature}</b></span>}
        {song.difficulty && <span className={`level level-${song.difficulty}`}>{DIFFICULTY_LABELS[song.difficulty]}</span>}
        {song.kit_number && <span>Kit <b>{song.kit_number}</b>{song.kit_name ? ` · ${song.kit_name}` : ''}</span>}
      </div>

      {error && <div className="notice error">{error}</div>}

      <div className="stage">
        <div className="stage-main">
          {(song.video_full && song.video_drumless) && (
            <div className="segmented" role="group" aria-label="Version">
              <button type="button" className={version === 'full' ? 'on' : ''} onClick={() => switchVersion('full')}>Full song</button>
              <button type="button" className={version === 'drumless' ? 'on' : ''} onClick={() => switchVersion('drumless')}>Drumless</button>
            </div>
          )}
          {videoId ? <Player ref={player} videoId={videoId} volume={volume} onTime={onTime} /> : <div className="player-frame empty-video">No video added yet.</div>}

          {videoId && (
            <div className="practice">
              <div className="control">
                <span className="control-label">Speed</span>
                <div className="segmented small">
                  {SPEEDS.map((r) => (
                    <button key={r} type="button" className={speed === r ? 'on' : ''} onClick={() => changeSpeed(r)}>
                      {r === 1 ? '100%' : `${Math.round(r * 100)}%`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="control">
                <span className="control-label">Loop</span>
                <button type="button" className="btn small ghost" onClick={() => setPoint('a')}>Start {loop.a !== null ? clock(loop.a) : ''}</button>
                <button type="button" className="btn small ghost" onClick={() => setPoint('b')}>End {loop.b !== null ? clock(loop.b) : ''}</button>
                {loop.a !== null && loop.b !== null && (
                  <button type="button" className={`btn small ${loop.on ? '' : 'ghost'}`} onClick={() => setLoop((l) => ({ ...l, on: !l.on }))}>
                    {loop.on ? 'Looping' : 'Loop off'}
                  </button>
                )}
                {(loop.a !== null || loop.b !== null) && (
                  <button type="button" className="link" onClick={() => setLoop({ a: null, b: null, on: false })}>Clear</button>
                )}
              </div>
              <div className="control">
                <span className="control-label">Volume</span>
                <input type="range" min="5" max="100" step="5" value={master} onChange={(e) => changeMaster(Number(e.target.value))} aria-label="Volume" />
                <span className="small-text muted">{master}%</span>
              </div>
              {me.canEdit && (
                <div className="control" title="Make this song louder or quieter than the others. Saved for everyone.">
                  <span className="control-label">Level</span>
                  <button type="button" className="btn small ghost" onClick={() => trim(-1)} aria-label="Quieter">−</button>
                  <span className="small-text">{gainDb > 0 ? '+' : ''}{gainDb} dB</span>
                  <button type="button" className="btn small ghost" onClick={() => trim(1)} disabled={songVolume >= 100} aria-label="Louder">+</button>
                </div>
              )}
              <span className="now">{clock(time)}</span>
            </div>
          )}
        </div>

        <aside className="markers">
          <h2>Sections</h2>
          {markers.length === 0 && <p className="muted small-text">No sections marked{song.video_full && song.video_drumless ? ' for this version' : ''}.</p>}
          <ul>
            {markers.map((m) => (
              <li key={m.id}>
                <button type="button" className="marker" onClick={() => player.current?.seek(m.seconds)}>
                  <span className="time">{clock(m.seconds)}</span> {m.label}
                </button>
                {me.canEdit && <button type="button" className="remove" aria-label={`Remove ${m.label}`} onClick={() => removeMarker(m.id)}>×</button>}
              </li>
            ))}
          </ul>
          {me.canEdit && videoId && (
            <form className="marker-form" onSubmit={saveMarker}>
              <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={`Name, at ${clock(time)}`} maxLength={80} aria-label="Section name" />
              <button className="btn small" disabled={busy || !label.trim()}>Mark</button>
            </form>
          )}
        </aside>
      </div>

      <div className="notes">
        <section className={`panel ${hasModule ? '' : 'blank'}`}>
          <h2>Drum module</h2>
          {song.kit_number || song.kit_name ? (
            <p className="kit">{song.kit_number && <span className="kit-no">{song.kit_number}</span>}{song.kit_name}</p>
          ) : null}
          {hasSounds && (
            <dl className="sounds">
              {song.sound_kick && <><dt>Kick</dt><dd>{song.sound_kick}</dd></>}
              {song.sound_snare && <><dt>Snare</dt><dd>{song.sound_snare}</dd></>}
              {song.sound_crash && <><dt>Crash</dt><dd>{song.sound_crash}</dd></>}
            </dl>
          )}
          {hasSounds && <p className="muted small-text">Sound tips for the Roland TD-50X, suggested by AI.</p>}
          {song.module_notes ? <div className="prose">{song.module_notes}</div> : !hasModule && <p className="muted">No module settings yet.</p>}
        </section>
        <section className={`panel ${hasTab ? '' : 'blank'}`}>
          <h2>From the tab</h2>
          {song.tab_url && <p><a href={song.tab_url} target="_blank" rel="noreferrer noopener">Open the drum tab ↗</a></p>}
          {song.hihat && <p className="hihat"><strong>Hi-hat:</strong> {song.hihat}</p>}
          {song.kick && <p className="hihat"><strong>Kick pattern:</strong> {song.kick} <span className="muted small-text">(number of kicks on each beat, 1-2-3-4)</span></p>}
          {song.tab_notes ? <pre className="tab">{song.tab_notes}</pre> : !song.tab_url && !song.hihat && !song.kick && <p className="muted">No tab details yet.</p>}
        </section>
        <GrooveGrid song={song} canEdit={me.canEdit} onSaved={setSong} />
        <section className={`panel wide ${song.general_notes ? '' : 'blank'}`}>
          <h2>Notes</h2>
          {song.general_notes ? <div className="prose">{song.general_notes}</div> : <p className="muted">No notes yet.</p>}
        </section>
      </div>
      {song.updated_by && <p className="muted small-text">Last edited by {song.updated_by}, {new Date(song.updated_at).toLocaleDateString()}</p>}
    </article>
  );
}
