/* Thin wrapper over the API. Failures surface the server's own message,
 * which is written to be shown to a person as-is. */

async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: options.body ? { 'content-type': 'application/json' } : undefined,
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) throw new Error(body?.error ?? 'The request failed.');
  return body;
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

export const getMe = () => request('/me');
export const listSongs = () => request('/songs');
export const getSong = (id) => request(`/songs/${id}`);
export const createSong = (song) => request('/songs', json('POST', song));
export const updateSong = (id, song) => request(`/songs/${id}`, json('PUT', song));
export const deleteSong = (id) => request(`/songs/${id}`, { method: 'DELETE' });
export const addMarker = (id, marker) => request(`/songs/${id}/markers`, json('POST', marker));
export const deleteMarker = (id, markerId) => request(`/songs/${id}/markers/${markerId}`, { method: 'DELETE' });
export const setGroove = (id, groove) => request(`/songs/${id}/groove`, json('PUT', { groove }));
export const setGain = (id, body) => request(`/songs/${id}/gain`, json('PUT', body));
