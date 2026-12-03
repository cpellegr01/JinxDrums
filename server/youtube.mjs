/* What YouTube itself measured about a video's loudness.
 *
 * Every YouTube watch page carries the track's integrated loudness in LKFS
 * (`trackAbsoluteLoudnessLkfs`). The player uses it to turn loud uploads
 * down to -14 LKFS; it never turns a quiet one up. Jinx Drums stores it so
 * the song page can set the player's volume and make every song play at the
 * same level (see src/loudness.js). A failure is never fatal: the song just
 * plays at the default volume. */

const TIMEOUT_MS = 8000;

export async function fetchLoudness(videoId, fetchImpl = globalThis.fetch) {
  if (!videoId) return null;
  try {
    const res = await fetchImpl(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
      headers: { 'accept-language': 'en', 'user-agent': 'Mozilla/5.0 (compatible; JinxDrums)' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return parseLoudness(await res.text());
  } catch {
    return null;
  }
}

export function parseLoudness(html) {
  const m = String(html).match(/"trackAbsoluteLoudnessLkfs":\s*(-?\d+(?:\.\d+)?)/)
    ?? String(html).match(/"perceptualLoudnessDb":\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const v = Math.round(Number(m[1]) * 10) / 10;
  return Number.isFinite(v) && v > -70 && v < 10 ? v : null;
}
