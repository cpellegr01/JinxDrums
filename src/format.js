export const DIFFICULTY_LABELS = { 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced' };

export const STATUS_LABELS = { wishlist: 'Wish list', learning: 'Learning', ready: 'Ready' };

export const thumb = (videoId) => (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null);

/* 83.4 → "1:23" */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds ?? 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/* "1:23", "83", "1:02:03" → seconds, or null. */
export function parseClock(text) {
  const t = String(text ?? '').trim();
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) return null;
  return t.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}
