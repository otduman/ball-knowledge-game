/** The browser's storage, or null where it is switched off. */
export function storage(): Storage | null {
  try {
    // Private-mode Safari and locked-down embeddings throw on access.
    const probe = '__bk_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}
