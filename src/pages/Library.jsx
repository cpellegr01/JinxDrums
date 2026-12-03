import { useEffect, useMemo, useState } from 'react';
import { listSongs } from '../api.js';
import { href, go, rememberLibrary } from '../router.js';
import { STATUS_LABELS, DIFFICULTY_LABELS, thumb } from '../format.js';

const FILTERS = [['all', 'All'], ['ready', 'Ready'], ['learning', 'Learning'], ['wishlist', 'Wish list']];

export default function Library({ me, params }) {
  const [songs, setSongs] = useState(null);
  const [error, setError] = useState(null);
  const [text, setText] = useState(params.q ?? '');
  const status = params.status ?? 'all';
  const artist = params.artist ?? '';
  const level = params.level ?? '';

  useEffect(() => { listSongs().then(setSongs).catch((e) => setError(e.message)); }, []);
  useEffect(() => { rememberLibrary(); }, [params]);

  const setParam = (key, value) => {
    const next = { ...params, [key]: value };
    if (!value || value === 'all') delete next[key];
    go('library', null, Object.keys(next).length ? next : undefined);
  };

  const artists = useMemo(() => [...new Set((songs ?? []).map((s) => s.artist))]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })), [songs]);

  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    return (songs ?? []).filter((s) => (status === 'all' || s.status === status)
      && (!artist || s.artist === artist)
      && (!level || String(s.difficulty) === level)
      && (!q || `${s.title} ${s.artist}`.toLowerCase().includes(q)));
  }, [songs, text, status, artist, level]);

  if (error) return <div className="notice error">{error}</div>;
  if (!songs) return <div className="loading">Loading songs…</div>;

  return (
    <section>
      <div className="library-head">
        <div>
          <h1>Song library</h1>
          <p className="muted">{songs.length} songs · {artists.length} artists</p>
        </div>
        <input
          className="search" type="search" placeholder="Search songs or artists" value={text}
          onChange={(e) => setText(e.target.value)} aria-label="Search songs or artists"
        />
      </div>

      <div className="filters">
        <div className="chips" role="group" aria-label="Status">
          {FILTERS.map(([key, label]) => (
            <button key={key} type="button" className={`chip ${status === key ? 'on' : ''}`} onClick={() => setParam('status', key)}>
              {label}
            </button>
          ))}
        </div>
        <div className="selects">
        <select value={level} onChange={(e) => setParam('level', e.target.value)} aria-label="Drum difficulty">
          <option value="">Any difficulty</option>
          <option value="1">Beginner</option>
          <option value="2">Intermediate</option>
          <option value="3">Advanced</option>
        </select>
        <select value={artist} onChange={(e) => setParam('artist', e.target.value)} aria-label="Artist">
          <option value="">All artists</option>
          {artists.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="empty">
          <p>No songs match.</p>
          {me.canEdit && <a className="btn" href={href('new')}>Add a song</a>}
        </div>
      ) : (
        <ul className="grid">
          {shown.map((s) => (
            <li key={s.id}>
              <a className="card" href={href('song', s.id)}>
                <div className="thumb">
                  {s.video_full ? <img src={thumb(s.video_full)} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <div className="no-video">No video yet</div>}
                  <span className={`status ${s.status}`}>{STATUS_LABELS[s.status]}</span>
                </div>
                <div className="card-body">
                  <strong>{s.title}</strong>
                  <span className="muted">{s.artist}</span>
                  <div className="tags">
                    {s.difficulty && <span className={`tag level level-${s.difficulty}`}>{DIFFICULTY_LABELS[s.difficulty]}</span>}
                    {s.video_drumless && <span className="tag">Drumless</span>}
                    {s.bpm && <span className="tag">{s.bpm} BPM</span>}
                    {s.kit_number && <span className="tag">Kit {s.kit_number}</span>}
                    {s.has_notes && <span className="tag accent">Notes</span>}
                  </div>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
