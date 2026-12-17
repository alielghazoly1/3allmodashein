import { z } from 'zod';

/**
 * The sorting desk: the customers' photos of everything in our warehouse still to sort. Each photo is marked when its
 * piece is found («لقيتها»); an order whose photos are all found is ready to move to «تم الفرز».
 *
 * Search by photo: every photo has a «fingerprint» — vectors of VISUAL.dims numbers made on the team's own devices
 * (apps/admin/src/features/sorting/visual) and kept on the server, once for everyone: one for the photo, and for a tall
 * one (a phone screenshot) one for each part of it. A piece photographed at the desk gets one too, and the server
 * answers with the photos closest to it.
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
  version: 'fashion-clip-q4-1',
  dims: 512,
  /** Parts of one photo that may have their own vector (top, middle, bottom of a screenshot). */
  maxParts: 3,
  /** Fingerprints sent together (the API takes small JSON bodies). */
  batch: 8,
});

/** The vectors travel as base64 of `dims` signed bytes (a photo's: one after the other). */
const base64Length = (bytes) => Math.ceil(bytes / 3) * 4;
const vectorSchema = (maxParts) =>
  z
    .string({ error: 'حدّث الصفحة وجرب تاني' })
    .max(base64Length(VISUAL.dims * maxParts), 'حدّث الصفحة وجرب تاني')
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'حدّث الصفحة وجرب تاني')
    .refine((value) => {
      const bytes = (value.length / 4) * 3 - (value.match(/=*$/)[0].length);
      return value.length % 4 === 0 && bytes > 0 && bytes % VISUAL.dims === 0;
    }, 'حدّث الصفحة وجرب تاني');
export const photoIdSchema = z.string({ error: 'صورة غير صالحة' }).regex(/^[\w-]{1,120}$/, 'صورة غير صالحة');

/** POST /admin/sorting/vectors — fingerprints made by this device. */
export const photoVectorsSchema = z.strictObject({
  version: z.literal(VISUAL.version, { error: 'حدّث الصفحة وجرب تاني' }),
  items: z.array(z.strictObject({ id: photoIdSchema, vector: vectorSchema(VISUAL.maxParts) })).min(1).max(VISUAL.batch),
});

/** POST /admin/sorting/search — the piece in hand. */
export const photoSearchSchema = z.strictObject({ version: z.literal(VISUAL.version, { error: 'حدّث الصفحة وجرب تاني' }), vector: vectorSchema(1) });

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
