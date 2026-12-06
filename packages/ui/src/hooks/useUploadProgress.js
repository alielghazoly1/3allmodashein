import { useId, useSyncExternalStore } from 'react';
import { uploadProgress } from '../lib/uploadProgress.js';

/**
 * Progress of the upload started by this component.
 *   const { uploadId, progress } = useUploadProgress();
 *   createOrder({ formData, uploadId });       // the API reports progress under this id
 *   progress → null | { percent: 0–100, phase: 'uploading' | 'processing' }
 */
export function useUploadProgress() {
  const uploadId = useId();
  const progress = useSyncExternalStore(
    uploadProgress.subscribe,
    () => uploadProgress.get(uploadId),
    () => null,
  );
  return { uploadId, progress };
}

/** Progress of an upload started elsewhere under a known id (e.g. a file of a draft kept in the store) — null when idle. */
export function useUploadProgressOf(uploadId) {
  return useSyncExternalStore(
    uploadProgress.subscribe,
    () => (uploadId ? uploadProgress.get(uploadId) : null),
    () => null,
  );
}
