import { UPLOAD_LIMITS } from '@3allmoda/shared';
import { ApiError } from '../core/ApiError.js';
import { deleteMedia, uploadAudio } from './storage.js';

/** A recording is measured by the browser and by Cloudinary a little differently. */
const VOICE_GRACE_SECONDS = 5;

/**
 * Stores a voice note (a support message, an order) — refused when it is longer than allowed, which only the stored
 * file can tell (the browser could say anything). `waveform`: the bars drawn while it was recorded.
 *   maxSeconds — 2 minutes for support messages, 4 with an order (ORDER_LIMITS.maxVoiceSeconds)
 */
export async function storeVoiceNote(file, { folder, waveform, maxSeconds = UPLOAD_LIMITS.maxVoiceSeconds }) {
  const voice = await uploadAudio(file.buffer, { folder });
  if (voice.duration > maxSeconds + VOICE_GRACE_SECONDS) {
    await deleteMedia([voice]);
    throw ApiError.badRequest(`الفويس طويل — أقصى مدة ${maxSeconds / 60} دقايق`, undefined, 'FILE_TOO_LARGE');
  }
  return { ...voice, ...(waveform?.length && { waveform }) };
}
