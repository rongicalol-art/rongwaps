/**
 * Brotli level for a `/data` file. Learners download these on phones, so smaller beats a faster build:
 * 10 makes every pack 11-25% smaller than 6 (all packs: 43.3 MB -> 38.3 MB) for about 9 s more build.
 * 11 saves only 1 MB more and costs about 17 s on top, so it is kept for the search files: every phone that
 * searches downloads them once and whole (the dictionary index is 4.1 MB at 6 and 3.3 MB at 11).
 */
export const brotliQuality = (path: string) => /\/search\/[^/]+\.json$/.test(path) ? 11 : 10;
