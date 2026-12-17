/**
 * Profile cover presets, with no other imports: the profile slice is part of the app's first load, and
 * importing them from shared/lobby.ts pulled the Study together and race rules (and through them the
 * book table's chunk) onto it. The profile slice and the visit card (shared/lobby.ts) share this list.
 */
export const COVER_PRESETS = ['clay', 'ink', 'honey', 'jade', 'plum', 'plain'] as const;
export type CoverPreset = typeof COVER_PRESETS[number];
