import crypto from 'node:crypto';
import { ORDER_CODE, TICKET_CODE_PREFIX, UPLOAD_LIMITS } from '@3allmoda/shared';
import { SupportTicket } from '../../models/SupportTicket.js';
import { ApiError } from '../../core/ApiError.js';
import { deleteMedia, uploadAudio, uploadImages } from '../../services/storage.js';

export const TICKET_POPULATE = [
  { path: 'order', select: 'code status' },
  { path: 'messages.staff', select: 'name' },
];

/** S-K7Q2M9 */
export function generateTicketCode() {
  let code = TICKET_CODE_PREFIX;
  for (let i = 0; i < ORDER_CODE.length; i += 1) code += ORDER_CODE.alphabet[crypto.randomInt(ORDER_CODE.alphabet.length)];
  return code;
}

/** "s-k7q2m9" / "K7Q2M9" → "S-K7Q2M9" (or null). */
export function normalizeTicketCode(value) {
  const raw = String(value ?? '').trim().toUpperCase().replace(/^S-?/, '');
  return new RegExp(`^[${ORDER_CODE.alphabet}]{${ORDER_CODE.length}}$`).test(raw) ? `${TICKET_CODE_PREFIX}${raw}` : null;
}

const NO_MEDIA = { images: [], voice: null };

/** A message must contain something: text, a photo or a voice note. */
export function assertHasContent(text, media = NO_MEDIA) {
  if (text || media.images.length || media.voice) return;
  const message = 'اكتب رسالتك أو ابعت صورة أو فويس';
  throw ApiError.unprocessable(message, [{ field: 'message', message }]);
}

const VOICE_GRACE_SECONDS = 5;

async function storeVoice(file, waveform) {
  const voice = await uploadAudio(file.buffer, { folder: 'support/voice' });
  if (voice.duration > UPLOAD_LIMITS.maxVoiceSeconds + VOICE_GRACE_SECONDS) {
    await deleteMedia([voice]);
    throw ApiError.badRequest(`الفويس طويل — أقصى مدة ${UPLOAD_LIMITS.maxVoiceSeconds / 60} دقايق`, undefined, 'FILE_TOO_LARGE');
  }
  return { ...voice, ...(waveform?.length && { waveform }) };
}

/** Uploads the photos and the voice note of a message → attachments to store. */
export async function storeAttachments(media = NO_MEDIA, { waveform } = {}) {
  const images = media.images.length
    ? (await uploadImages(media.images.map((file) => file.buffer), { folder: 'support' })).map((image) => ({ ...image, kind: 'image' }))
    : [];
  try {
    const voice = media.voice ? [await storeVoice(media.voice, waveform)] : [];
    return [...images, ...voice];
  } catch (err) {
    await deleteMedia(images);
    throw err;
  }
}

export function buildMessage({ author, staffId, text, attachments = [] }) {
  return { author, staff: staffId, body: text ?? '', attachments, at: new Date() };
}

/**
 * New conversation. When enabled, the automatic acknowledgment is added ONCE,
 * right after the customer's first message — never on later messages.
 */
export async function createTicket({ customerId, topic, orderId, firstMessage, autoReply }) {
  const messages = [firstMessage];
  if (autoReply) messages.push({ author: 'system', body: autoReply, at: new Date(firstMessage.at.getTime() + 1) });

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await SupportTicket.create({
        code: generateTicketCode(),
        customer: customerId,
        order: orderId,
        topic,
        status: 'open',
        messages,
        lastMessageAt: new Date(),
        waitingSince: firstMessage.at,
      });
    } catch (err) {
      if (err?.code === 11000 && err.keyPattern?.code) continue;
      throw err;
    }
  }
  throw new Error('Could not generate a unique ticket code');
}
