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
