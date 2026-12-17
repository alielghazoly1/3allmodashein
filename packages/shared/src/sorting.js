import { z } from 'zod';

/**
 * The sorting desk: the customers' photos of everything in our warehouse still to sort. Each photo is marked when its
 * piece is found («لقيتها»); an order whose photos are all found is ready to move to «تم الفرز».
 *
 * Search by photo: every photo has a «fingerprint» — vectors of VISUAL.dims numbers, made once on the server
 * (server/src/services/visual): one for the photo, and for a tall one (a phone screenshot) one for each part of it. A
 * piece photographed at the desk gets one too, and the answer is the photos still to find closest to it.
 */
export const SORTING = Object.freeze({
  /** Orders per page of the gallery and of the list. */
  pageSize: 24,
  /** What a scanned code or a search may be. */
  maxCodeLength: 200,
  /** Closest photos shown for a piece. */
  searchResults: 24,
});

export const VISUAL = Object.freeze({
  /** Changes with the model or how the numbers are made: older fingerprints are then made again. */
  version: 'fashion-clip-q4-2',
  dims: 512,
  /** The photo sent to search with is made this small first (its short side): quick on any network, all the model needs. */
  searchSide: 512,
});

export const photoIdSchema = z.string({ error: 'صورة غير صالحة' }).regex(/^[\w-]{1,120}$/, 'صورة غير صالحة');

/** PUT /admin/sorting/orders/:id/found — «لقيتها», or taken back. `code`: the barcode scanned on the piece, remembered. */
export const foundSchema = z.strictObject({
  photo: photoIdSchema,
  found: z.boolean({ error: 'حدّث الصفحة وجرب تاني' }),
  code: z
    .string()
    .max(SORTING.maxCodeLength)
    .transform((value) => normalizeScan(value) ?? undefined)
    .optional(),
});

/**
 * What a scanner read, ready to be looked up: the last part of a web address (a QR code), capitals, no spaces —
 * null when there is nothing to look for (under 4 characters).
 */
export function normalizeScan(value) {
  const raw = String(value ?? '')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .slice(0, SORTING.maxCodeLength);
  const code = raw.replace(/\s+/g, '').toUpperCase();
  return code.length >= 4 ? code : null;
}
