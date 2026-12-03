/* Same volume for every song.
 *
 * YouTube measures each video's loudness (LKFS) and its player turns
 * anything louder than -14 LKFS down to -14. It never turns a quiet video
 * up, and the player's volume can only go down from 100. So the only way to
 * make every song equally loud is to bring them all down to one level a
 * little below the quietest common case: TARGET_LKFS. A song quieter than
 * that plays at full volume, and its admin gain can't lift it further.
 *
 * gainDb is the per-song, per-version trim an administrator sets by ear.
 * The listener's own master slider multiplies the result. */

export const TARGET_LKFS = -17;
export const YOUTUBE_REFERENCE_LKFS = -14;
export const DEFAULT_VOLUME = 71;

export function volumeFor(lkfs, gainDb = 0) {
  const gain = Number(gainDb) || 0;
  if (lkfs === null || lkfs === undefined || !Number.isFinite(Number(lkfs))) {
    return clamp(DEFAULT_VOLUME * 10 ** (gain / 20));
  }
  const played = Math.min(Number(lkfs), YOUTUBE_REFERENCE_LKFS);
  return clamp(100 * 10 ** ((TARGET_LKFS - played + gain) / 20));
}

const clamp = (v) => Math.max(1, Math.min(100, Math.round(v)));
