export const BRAND = Object.freeze({
  name: '3allmodashein',
  tagline: 'تابع طلبك خطوة بخطوة',
  instagram: 'https://www.instagram.com/3allmodashein/',
});

export const UPLOAD_LIMITS = Object.freeze({
  /** Max size the server accepts (after the browser has compressed the photo). */
  maxImageSizeMB: 8,
  maxImageBytes: 8 * 1024 * 1024,
  /** Phones take huge photos — the picker accepts up to this and compresses before uploading. */
  maxPickSizeMB: 30,
  maxPickBytes: 30 * 1024 * 1024,
  /** Stored images never exceed this many pixels on their longest side (small Cloudinary storage). */
  maxStoredDimension: 1600,
  allowedImageMimeTypes: Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif']),
  maxSortingPhotos: 10,
  /** Voice notes */
  maxAudioSizeMB: 6,
  maxAudioBytes: 6 * 1024 * 1024,
  maxVoiceSeconds: 120,
  allowedAudioMimeTypes: Object.freeze([
    'audio/webm',
    'video/webm',
    'audio/ogg',
    'audio/opus',
    'audio/mp4',
    'video/mp4',
    'audio/x-m4a',
    'audio/aac',
    'audio/mpeg',
    'audio/wav',
    'audio/vnd.wave',
  ]),
});

export const ORDER_LIMITS = Object.freeze({
  maxLinks: 30,
  /** A bag link split by the payment reviewer into the products inside it (orders before the product list). */
  maxSplitProducts: 100,
  maxSplitQty: 99,
  maxSplitNoteLength: 120,
  /**
   * The team's list of what to buy for an order (team only): each product is a SHEIN link, photos and/or a note
   * (size, color…) — any of them, the link too, can be left out.
   */
  maxProducts: 100,
  maxProductQty: 99,
  maxProductNoteLength: 500,
  maxProductImages: 10,
  maxProductImagesTotal: 150,
  /** Notes of the orders sent before the page had one free text box (they are still shown). */
  maxNoteLength: 500,
  /** What the customer writes with the order: the bag / product links, and under them what they want. */
  maxDetailsLength: 5000,
  /** Photos the customer adds to the order (screenshots of the bag, of a product, a size chart…). */
  maxRequestImages: 25,
  /** The voice note sent with an order (support messages keep UPLOAD_LIMITS.maxVoiceSeconds). */
  maxVoiceSeconds: 240,
  /** Anti-spam only — customers can have many orders under review at the same time. */
  maxPendingPerCustomer: 20,
  /** Orders moved one step together (bulk actions of the dashboard). */
  maxBulk: 100,
});

/**
 * The files of an order being prepared are uploaded one by one while the customer fills the page
 * (POST /orders/uploads), and become the order's when it is sent. Until then they are "pending".
 */
export const ORDER_UPLOADS = Object.freeze({
  purposes: Object.freeze(['receipt', 'image', 'voice']),
  /** Never sent with an order within this time → deleted. */
  keepHours: 24,
  /** The page forgets a saved draft a little before its files are deleted. */
  draftKeepHours: 20,
  /** Uploaded and not sent yet, per customer — a full order is 27 files (25 photos, the receipt, a voice note). */
  maxPending: 60,
});

/**
 * Photos the team adds while preparing an order's products are uploaded one by one as they are picked (POST
 * /admin/uploads) and become the order's when the list is saved. Never saved within keepHours → deleted.
 */
export const STAFF_UPLOADS = Object.freeze({
  purposes: Object.freeze(['product']),
  keepHours: 24,
  /** Uploaded and not saved yet, per team member. */
  maxPending: 300,
});

export const SUPPORT_LIMITS = Object.freeze({
  maxMessageLength: 2000,
  maxOpenTicketsPerCustomer: 10,
  maxImagesPerMessage: 4,
  maxAutoReplyLength: 500,
  maxWaveformBars: 64,
});

export const PASSWORD_RULES = Object.freeze({ min: 8, max: 128 });

export const PAGINATION = Object.freeze({ defaultLimit: 20, maxLimit: 100 });

/** Order codes look like 3M-K7Q2M9 (no 0/O/1/I to avoid confusion when read over the phone). */
export const ORDER_CODE = Object.freeze({
  prefix: '3M-',
  alphabet: '23456789ABCDEFGHJKLMNPQRSTUVWXYZ',
  length: 6,
});

/** "3m-k7q2m9", "#K7Q2M9", "k7q2m9" → "3M-K7Q2M9" (or null). */
export function normalizeOrderCode(value) {
  const raw = String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
    .replace(/^3M-?/, '');
  const pattern = new RegExp(`^[${ORDER_CODE.alphabet}]{${ORDER_CODE.length}}$`);
  return pattern.test(raw) ? `${ORDER_CODE.prefix}${raw}` : null;
}
