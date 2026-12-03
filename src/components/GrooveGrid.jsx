import { useEffect, useState } from 'react';
import { setGroove } from '../api.js';

/* Two bars of 16th notes, one row for the kick and one for the snare.
 * Stored as 64 characters: the 32 kick cells, then the 32 snare cells. */
const STEPS = 32;
/* Snare drawn above kick, as on a drum tab; storage order is unchanged. */
const ROWS = [{ key: 'snare', label: 'Snare', offset: STEPS }, { key: 'kick', label: 'Kick', offset: 0 }];
const COUNTS = ['1', 'e', '&', 'a', '2', 'e', '&', 'a', '3', 'e', '&', 'a', '4', 'e', '&', 'a'];
const EMPTY = '-'.repeat(STEPS * 2);

export default function GrooveGrid({ song, canEdit, onSaved }) {
  const [cells, setCells] = useState(song.groove || EMPTY);
  const [error, setError] = useState(null);

  useEffect(() => { setCells(song.groove || EMPTY); }, [song.id, song.groove]);

  if (!canEdit && !song.groove) return null;

  const toggle = async (i) => {
    if (!canEdit) return;
    const next = cells.slice(0, i) + (cells[i] === 'x' ? '-' : 'x') + cells.slice(i + 1);
    setCells(next);
    setError(null);
    try { onSaved(await setGroove(song.id, next)); } catch (err) { setError(err.message); setCells(cells); }
  };

  const clear = async () => {
    setCells(EMPTY);
    try { onSaved(await setGroove(song.id, '')); } catch (err) { setError(err.message); }
  };

  return (
    <section className="panel wide groove">
      <div className="groove-head">
        <h2>Snare &amp; kick, 2 bars</h2>
        {canEdit && cells.includes('x') && <button type="button" className="btn small ghost" onClick={clear}>Clear</button>}
      </div>
      {canEdit && <p className="muted small-text">Tap a box to add or remove a hit. It saves straight away.</p>}
      <div className="groove-bars">
        {[0, 1].map((bar) => (
          <div className="groove-bar" key={bar}>
            <div className="groove-row counts" aria-hidden="true">
              <span className="groove-label">Bar {bar + 1}</span>
              {COUNTS.map((c, i) => <span key={i} className={`groove-count ${i % 4 === 0 ? 'beat' : ''}`}>{c}</span>)}
            </div>
            {ROWS.map((row) => (
              <div className="groove-row" key={row.key}>
                <span className="groove-label">{row.label}</span>
                {COUNTS.map((c, i) => {
                  const index = row.offset + bar * 16 + i;
                  const on = cells[index] === 'x';
                  return (
                    <button
                      type="button"
                      key={i}
                      className={`groove-cell ${row.key} ${on ? 'on' : ''} ${i % 4 === 0 ? 'beat' : ''}`}
                      onClick={() => toggle(index)}
                      disabled={!canEdit}
                      aria-pressed={on}
                      aria-label={`${row.label}, bar ${bar + 1}, ${c}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
