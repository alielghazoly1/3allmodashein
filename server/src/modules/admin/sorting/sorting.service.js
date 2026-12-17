import { ORDER_STATUS as S, SORTING, VISUAL, escapeRegex, normalizeGshNumber, normalizeOrderCode, normalizeScan } from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { Batch } from '../../../models/Batch.js';
import { PhotoVector } from '../../../models/PhotoVector.js';
import { ApiError } from '../../../core/ApiError.js';
import { orderSearchFilter } from '../../../services/search.js';
import { logger } from '../../../config/logger.js';
import { imageUrl } from '../../../services/storage.js';
import { fingerprint } from '../../../services/visual/fingerprint.js';
import { attachmentId } from '../../orders/requestVersion.js';

/**
 * The sorting desk (packages/shared/src/sorting.js): the orders in our warehouse waiting to be sorted, seen as the
 * customers' photos. Never money.
 */

export const WAITING = { status: S.IN_WAREHOUSE };
export const SORTING_SELECT = 'code status customer batch request links note payment.itemsCount found openShortages shortages createdAt updatedAt';
export const SORTING_POPULATE = [
  { path: 'customer', select: 'name' },
  { path: 'batch', select: 'number stage' },
  { path: 'found.by', select: 'name' },
];

export const photosOf = (order) => (order.request?.attachments ?? []).filter((item) => item.kind === 'image');

/** Orders by code, customer, phone, GSH — or by words the customer wrote. */
export async function deskFilter(q) {
  if (!q) return WAITING;
  const found = await orderSearchFilter(q);
  const words = { $regex: escapeRegex(q), $options: 'i' };
  return { $and: [WAITING, { $or: [found, { 'request.text': words }, { note: words }, { links: words }] }] };
}

export async function deskSummary() {
  const [row] = await Order.aggregate([
    { $match: WAITING },
    {
      $project: {
        images: { $filter: { input: { $ifNull: ['$request.attachments', []] }, cond: { $eq: ['$$this.kind', 'image'] } } },
        found: { $size: { $ifNull: ['$found', []] } },
      },
    },
    { $project: { photos: { $size: '$images' }, found: 1 } },
    {
      $group: {
        _id: null,
        orders: { $sum: 1 },
        photos: { $sum: '$photos' },
        found: { $sum: { $min: ['$found', '$photos'] } },
        withoutPhotos: { $sum: { $cond: [{ $eq: ['$photos', 0] }, 1, 0] } },
      },
    },
  ]);
  return { orders: row?.orders ?? 0, photos: row?.photos ?? 0, found: row?.found ?? 0, withoutPhotos: row?.withoutPhotos ?? 0 };
}

/** «لقيتها» / taken back: one atomic write on the order, only while it waits to be sorted and still has that photo. */
export async function markFound({ orderId, admin, photo, found, code }) {
  const order = await Order.findById(orderId).select('status request.attachments found').lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  if (order.status !== S.IN_WAREHOUSE) throw ApiError.conflict('الطلب ده اتفرز خلاص — حدّث الصفحة', undefined, 'ORDER_CHANGED');
  const image = photosOf(order).find((item) => attachmentId(item) === photo);
  if (!image) throw ApiError.conflict('الصورة دي اتشالت من الطلب — حدّث الصفحة', undefined, 'PHOTO_GONE');

  const match = { _id: order._id, ...WAITING, 'request.attachments.publicId': image.publicId };
  const updated = found
    ? await Order.updateOne(
        { ...match, 'found.photo': { $ne: photo } },
        { $push: { found: { photo, by: admin._id, at: new Date(), ...(code && { code }) } } },
        { runValidators: true },
      )
    : await Order.updateOne(match, { $pull: { found: { photo } } });
  if (updated.matchedCount) return;

  // nothing matched: marked already (fine), or the order moved a moment ago
  const now = await Order.findById(orderId).select('status found.photo').lean();
  if (now?.status !== S.IN_WAREHOUSE || !now.found?.some((entry) => entry.photo === photo)) {
    throw ApiError.conflict('الطلب ده اتغيّر من شوية — حدّث الصفحة', undefined, 'ORDER_CHANGED');
  }
}

/* ───────────── scan: a barcode / QR code ───────────── */

/**
 * What a scanned code belongs to, among the orders waiting: an order's own code, a bag (GSH or tracking number → its
 * orders), a SHEIN product number in what the customer sent, or a piece scanned before (its photo).
 *   → { filter, photos } (an order filter, or null; the photos the code was scanned on)
 */
export async function lookupScan(value) {
  const code = normalizeScan(value);
  if (!code) return { filter: null, photos: [] };

  const orderCode = normalizeOrderCode(code);
  if (orderCode) return { filter: { ...WAITING, code: orderCode }, photos: [] };

  const gsh = normalizeGshNumber(code);
  const batches = await Batch.find({ $or: [...(gsh ? [{ numbers: gsh }, { number: gsh }] : []), { 'trackings.number': { $in: [code, String(value).trim().toUpperCase()] } }] })
    .select('_id')
    .limit(5)
    .lean();
  if (batches.length) return { filter: { ...WAITING, batch: { $in: batches.map((batch) => batch._id) } }, photos: [] };

  // a product number: the whole number, in a link or in the words (never a part of a longer one)
  const whole = { $regex: `(^|[^A-Za-z0-9])${escapeRegex(codeOf(code))}($|[^A-Za-z0-9])`, $options: 'i' };
  const scanned = await Order.find({ 'found.code': code }).sort({ updatedAt: -1 }).limit(5).select('found').lean();
  const photos = scanned.flatMap((order) => order.found.filter((entry) => entry.code === code).map((entry) => entry.photo));
  return { filter: { ...WAITING, $or: [{ links: whole }, { 'request.text': whole }, { 'found.code': code }] }, photos };
}

/** The product number inside a SHEIN address (…-p-12345678.html), else the code itself. */
const codeOf = (code) => code.match(/-P-(\d{5,})/)?.[1] ?? code;

/* ───────────── search by photo ───────────── */

const vectorId = (photo) => `${VISUAL.version}:${photo}`;

/** The photos still to find: { photo, order } each — as { id → … }. */
async function photosLeft() {
  const orders = await Order.find(WAITING).select('request.attachments found.photo').lean();
  const left = new Map();
  for (const order of orders) {
    const found = new Set((order.found ?? []).map((entry) => entry.photo));
    for (const image of photosOf(order)) {
      const id = attachmentId(image);
      if (!found.has(id)) left.set(id, { order: order._id, image });
    }
  }
  return left;
}

const bytes = (value) => {
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(value.buffer ?? value);
  return new Int8Array(buffer.buffer, buffer.byteOffset, buffer.length);
};

/** Fingerprints never change: read from the database once per server, so a search only waits for the new ones. */
const known = new Map();
const KNOWN_MAX = 20_000;

/** → Map { photo → fingerprint } of those that have one. */
async function vectorsOf(photos) {
  const unread = photos.filter((photo) => !known.has(photo));
  if (unread.length) {
    if (known.size + unread.length > KNOWN_MAX) known.clear();
    const entries = await PhotoVector.find({ _id: { $in: (known.size ? unread : photos).map(vectorId) } }).select('photo vector').lean();
    for (const entry of entries) known.set(entry.photo, bytes(Buffer.from(entry.vector.buffer)));
  }
  return new Map(photos.filter((photo) => known.has(photo)).map((photo) => [photo, known.get(photo)]));
}

const PREPARE = { forMs: 12_000, together: 4, retryMs: 10 * 60_000 };
/** Photos that couldn't be read → when: they never hold the others, and are tried again later. */
const unreadable = new Map();
let preparing = null;

async function makeFingerprint(photo, image) {
  try {
    const response = await fetch(imageUrl(image, 'thumb'), { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`photo ${response.status}`);
    const vector = await fingerprint(Buffer.from(await response.arrayBuffer()), 'photo');
    await PhotoVector.updateOne({ _id: vectorId(photo) }, { $setOnInsert: { photo, version: VISUAL.version, vector, at: new Date() } }, { upsert: true });
  } catch (err) {
    if (err.code === 11000) return; // made by another server at the same moment
    unreadable.set(photo, Date.now());
    logger.warn({ err, photo }, 'A photo could not be prepared for search');
  }
}

async function prepare() {
  const until = Date.now() + PREPARE.forMs;
  for (;;) {
    const photos = await photosLeft();
    const have = await vectorsOf([...photos.keys()]);
    const missing = [...photos].filter(([id]) => !have.has(id) && !(Date.now() - unreadable.get(id) < PREPARE.retryMs));
    if (!missing.length || Date.now() > until) return { left: missing.length, total: photos.size };
    // anywhere in the list: two servers at it at once rarely do the same ones
    const start = Math.floor(Math.random() * Math.max(1, missing.length - PREPARE.together + 1));
    await Promise.all(missing.slice(start, start + PREPARE.together).map(([id, { image }]) => makeFingerprint(id, image)));
  }
}

/** Makes the fingerprints still missing, for a few seconds (asked again for the rest). → { left, total } */
export function prepareFingerprints() {
  preparing ??= prepare().finally(() => {
    preparing = null;
  });
  return preparing;
}

/** Cosine of the angle between two vectors: 1 the same, 0 nothing in common. */
function cosine(a, aStart, b, bStart) {
  let dot = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < VISUAL.dims; i += 1) {
    const x = a[aStart + i];
    const y = b[bStart + i];
    dot += x * y;
    aa += x * x;
    bb += y * y;
  }
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0;
}

/** How alike two fingerprints are: their closest parts. */
export function similarity(a, b) {
  let best = 0;
  for (let i = 0; i < a.length; i += VISUAL.dims) {
    for (let j = 0; j < b.length; j += VISUAL.dims) best = Math.max(best, cosine(a, i, b, j));
  }
  return best;
}

/**
 * The photos still to find closest to a fingerprint (a Buffer), closest first.
 *   → { matches: [{ id, order, score }], waiting: photos that have no fingerprint yet }
 */
export async function closestPhotos(vector, limit = SORTING.searchResults) {
  const left = await photosLeft();
  const wanted = bytes(vector);
  const vectors = await vectorsOf([...left.keys()]);
  const matches = [...vectors]
    .map(([id, entry]) => ({ id, order: left.get(id).order, score: similarity(wanted, entry) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  return { matches, waiting: left.size - vectors.size };
}

/** The fingerprint kept for a photo (found or not) — null if none. */
export async function fingerprintOf(photo) {
  const entry = await PhotoVector.findById(vectorId(photo)).select('vector').lean();
  return entry ? Buffer.from(entry.vector.buffer) : null;
}
