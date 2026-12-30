const listeners = new Set<() => void>();

/** Told when the phone itself stops a clip part way (a call, unplugged headphones), before that play settles. */
export const interruptions = {
  notify(): void { for (const listener of [...listeners]) listener(); },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};
