/**
 * Live upload progress, kept outside Redux (it changes many times per second).
 * The API base query writes into it while a file is being sent; components read it
 * with `useUploadProgress()`.  Value: { percent: 0–100, phase: 'uploading' | 'processing' }
 */
const values = new Map();
const listeners = new Set();

const emit = () => {
  for (const listener of listeners) listener();
};

export const uploadProgress = {
  get: (id) => values.get(id) ?? null,
  set(id, value) {
    values.set(id, value);
    emit();
  },
  clear(id) {
    if (values.delete(id)) emit();
  },
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
