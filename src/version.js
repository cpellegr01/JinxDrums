/* The single source of truth for the running version. Bumped on every
 * deploy; /api/health reports it so a deploy is verified as landed.
 * Format: MAJOR.MINOR.BUILD — bump BUILD for a fix, MINOR for a feature. */
export const VERSION = '0.3.4';
