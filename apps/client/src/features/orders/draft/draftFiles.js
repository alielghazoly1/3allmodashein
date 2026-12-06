/**
 * What the draft of an order can't keep in the Redux store (it only holds plain data): the picked files themselves,
 * their local previews, and the uploads in progress — to wait for them before sending, or to cancel one when its file
 * is taken off the page. Keyed by the item's key; kept while the tab lives (leaving the page and coming back finds them).
 */
const files = new Map(); // key → File | Blob
const previews = new Map(); // key → object URL
const uploads = new Map(); // key → { promise, cancel }

export const draftFiles = {
  put(key, file) {
    files.set(key, file);
  },

  has(key) {
    return files.has(key);
  },

  get(key) {
    return files.get(key) ?? null;
  },

  /** A local address to show / play the file before (or instead of) its uploaded copy. */
  previewUrl(key) {
    if (!previews.has(key) && files.has(key)) previews.set(key, URL.createObjectURL(files.get(key)));
    return previews.get(key) ?? null;
  },

  /** An upload of this file has started: it can be waited for and cancelled. */
  track(key, promise, cancel) {
    const entry = { promise, cancel };
    uploads.set(key, entry);
    promise
      .catch(() => {})
      .finally(() => {
        if (uploads.get(key) === entry) uploads.delete(key);
      });
  },

  isUploading(key) {
    return uploads.has(key);
  },

  /** Every upload still running (sending waits for them). */
  running() {
    return [...uploads.values()].map((entry) => entry.promise);
  },

  /** Forgets one file: its upload stops, its preview is freed. */
  drop(key) {
    uploads.get(key)?.cancel();
    uploads.delete(key);
    files.delete(key);
    const url = previews.get(key);
    if (url) URL.revokeObjectURL(url);
    previews.delete(key);
  },

  clear() {
    for (const key of new Set([...files.keys(), ...uploads.keys(), ...previews.keys()])) this.drop(key);
  },
};
