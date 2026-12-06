import { getErrorDetails, useUploadProgressOf } from '@3allmoda/ui';
import { draftFiles } from './draftFiles';

/**
 * Where a file of the draft is → { state, percent }
 *   state: 'preparing' (waiting its turn / being made smaller) | 'uploading' | 'saving' | 'uploaded' | 'failed'
 */
export function useItemUpload(item) {
  const progress = useUploadProgressOf(item?.status === 'uploading' ? item.key : null);
  if (!item) return { state: null, percent: null };
  if (item.status === 'uploaded') return { state: 'uploaded', percent: 100 };
  if (item.status === 'failed') return { state: 'failed', percent: null };
  if (!progress) return { state: 'preparing', percent: null };
  if (progress.phase === 'processing') return { state: 'saving', percent: 100 };
  return { state: 'uploading', percent: progress.percent };
}

export const isBusy = (upload) => upload.state === 'preparing' || upload.state === 'uploading' || upload.state === 'saving';

/** A failed file can go again while it is still on this device (after a reload it has to be picked again). */
export const canRetry = (item) => item.status === 'failed' && item.retryable && draftFiles.has(item.key);

/** The full-size picture of a draft photo, for <ImageViewer>: the file on this device, otherwise its uploaded copy. */
export const viewerImage = (item) => {
  const local = draftFiles.previewUrl(item.key);
  return { url: local ?? item.upload?.url ?? '', thumbUrl: item.upload?.thumbUrl ?? local ?? undefined };
};

/** A failure worth a full explanation (server or service trouble): reference number and a way to reach support. */
export const needsExplaining = (item) => item?.status === 'failed' && Boolean(item.problem) && Boolean(getErrorDetails(item.problem)?.needsSupport);
