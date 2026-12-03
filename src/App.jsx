import { useEffect, useState } from 'react';
import { useRoute, href } from './router.js';
import { getMe } from './api.js';
import Library from './pages/Library.jsx';
import Song from './pages/Song.jsx';
import SongEditor from './pages/SongEditor.jsx';
import { VERSION } from './version.js';

export default function App() {
  const route = useRoute();
  const [me, setMe] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { getMe().then(setMe).catch((e) => setError(e.message)); }, []);

  let page;
  if (error) page = <div className="notice error">{error}</div>;
  else if (!me) page = <div className="loading">Loading…</div>;
  else if (route.page === 'song' && route.id) page = <Song id={route.id} me={me} />;
  else if (route.page === 'edit' && route.id && me.canEdit) page = <SongEditor id={route.id} />;
  else if (route.page === 'new' && me.canEdit) page = <SongEditor />;
  else page = <Library me={me} params={route.params} />;

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href={href('library')}>
          <svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="24" rx="20" ry="7" /><path d="M12 24v16c0 3.9 9 7 20 7s20-3.1 20-7V24" /><path className="sticks" d="M20 10l10 12M44 10L34 22" /></svg>
          <span>Jinx Drums</span>
        </a>
        <nav>
          {me?.canEdit && <a className="btn small" href={href('new')}>Add song</a>}
          {me && <a className="apps-link" href={me.frontDoor}>Apps</a>}
        </nav>
      </header>
      <main>{page}</main>
      <footer>Jinx Drums v{VERSION}</footer>
    </div>
  );
}
