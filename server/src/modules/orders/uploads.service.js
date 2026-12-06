import { ORDER_LIMITS, ORDER_UPLOADS } from '@3allmoda/shared';
import { OrderUpload } from '../../models/OrderUpload.js';
import { Order } from '../../models/Order.js';
import { ApiError } from '../../core/ApiError.js';
import { audioUrl, deleteMedia, imageUrl, uploadImage } from '../../services/storage.js';
import { storeVoiceNote } from '../../services/voiceNotes.js';

/**
 * The files of an order the customer is still preparing (models/OrderUpload.js): stored the moment they are picked,
 * taken by the order when it is sent, deleted when nobody sends them.
 */

const FOLDERS = { receipt: 'receipts', image: 'orders/products', voice: 'orders/voice' };
const HOUR = 60 * 60 * 1000;

const kindOf = (purpose) => (purpose === 'voice' ? 'audio' : 'image');
const assetOf = (upload) => ({ kind: kindOf(upload.purpose), publicId: upload.media.publicId });
const keptSince = () => new Date(Date.now() - ORDER_UPLOADS.keepHours * HOUR);

/** What the page needs to show a stored file (signed links — the file itself stays private). */
export function toOrderUpload(upload) {
  const { media } = upload;
  const voice = upload.purpose === 'voice';
  return {
    id: String(upload._id),
    purpose: upload.purpose,
    url: voice ? audioUrl(media) : imageUrl(media, 'full'),
    thumbUrl: voice ? null : imageUrl(media, 'thumb'),
    width: media.width ?? null,
    height: media.height ?? null,
    duration: media.duration ?? null,
    waveform: media.waveform ?? null,
  };
}

const pickMedia = ({ publicId, version, format, width, height, bytes, duration, waveform }) => ({
  publicId,
  version,
  format,
  width,
  height,
  bytes,
  duration,
  ...(waveform?.length && { waveform }),
});

/** Stores one file of an order being prepared → the stored entry. */
export async function storeOrderUpload({ customerId, purpose, file, waveform }) {
  const pending = await OrderUpload.countDocuments({ customer: customerId, createdAt: { $gte: keptSince() } });
  if (pending >= ORDER_UPLOADS.maxPending) {
    throw ApiError.tooMany('رفعت ملفات كتير من غير ما تبعت الطلب — ابعت طلبك الأول، أو شيل الصور اللي مش محتاجها وجرب تاني', 'TOO_MANY_UPLOADS');
  }

  const stored =
    purpose === 'voice'
      ? await storeVoiceNote(file, { folder: FOLDERS.voice, waveform, maxSeconds: ORDER_LIMITS.maxVoiceSeconds })
      : await uploadImage(file.buffer, { folder: FOLDERS[purpose] });
  try {
    return await OrderUpload.create({ customer: customerId, purpose, media: pickMedia(stored) });
  } catch (err) {
    await deleteMedia([{ kind: kindOf(purpose), publicId: stored.publicId }]);
    throw err;
  }
}

/** The customer took a file off the page before sending: deleted at once (unless an order is being made with it). */
export async function discardOrderUpload({ customerId, uploadId }) {
  const upload = await OrderUpload.findOneAndDelete({ _id: uploadId, customer: customerId, claimedBy: { $exists: false } }).lean();
  if (upload) await deleteMedia([assetOf(upload)]);
}

const GONE = {
  receipt: 'صورة الوصل مبقتش موجودة عندنا — ارفعها تاني',
  image: 'صورة من صورك مبقتش موجودة عندنا — ارفعها تاني',
  voice: 'الفويس مبقاش موجود عندنا — سجّله تاني',
};

/**
 * Takes the files an order names, for that order only (`draftId`). Each must be this customer's, of the right kind,
 * and not taken by another order — otherwise nothing is taken, and each missing file is named (`receipt`, `images.2`,
 * `voice`) so the page can ask for that one again. The same draft sent twice takes the same files again.
 * → { receipt, images, voice, ids } — what the order keeps, and the entries to delete once it exists.
 */
export async function claimOrderUploads({ customerId, draftId, receipt, images = [], voice }) {
  const wanted = [
    { id: receipt, purpose: 'receipt', field: 'receipt' },
    ...images.map((id, index) => ({ id, purpose: 'image', field: `images.${index}` })),
    ...(voice ? [{ id: voice, purpose: 'voice', field: 'voice' }] : []),
  ];
  const ids = wanted.map((item) => item.id);

  await OrderUpload.updateMany(
    { _id: { $in: ids }, customer: customerId, $or: [{ claimedBy: { $exists: false } }, { claimedBy: draftId }] },
    { $set: { claimedBy: draftId } },
  );
  const claimed = await OrderUpload.find({ _id: { $in: ids }, customer: customerId, claimedBy: draftId }).lean();
  const byId = new Map(claimed.map((upload) => [String(upload._id), upload]));

  const missing = wanted.filter((item) => byId.get(item.id)?.purpose !== item.purpose);
  if (missing.length) {
    await releaseOrderUploads({ customerId, draftId });
    const details = missing.map((item) => ({ field: item.field, message: GONE[item.purpose] }));
    throw new ApiError(422, details[0].message, details, 'UPLOAD_MISSING');
  }

  const mediaOf = (item) => byId.get(item.id).media;
  return {
    receipt: mediaOf(wanted[0]),
    images: wanted.filter((item) => item.purpose === 'image').map(mediaOf),
    voice: voice ? mediaOf(wanted.at(-1)) : null,
    ids,
  };
}

/** The order could not be made: its files can be sent again (or taken off the page). */
export function releaseOrderUploads({ customerId, draftId }) {
  return OrderUpload.updateMany({ customer: customerId, claimedBy: draftId }, { $unset: { claimedBy: 1 } });
}

/** The order exists and keeps the files: their entries go (by id — whatever happened to the claim meanwhile). */
export function consumeOrderUploads({ customerId, ids }) {
  return OrderUpload.deleteMany({ _id: { $in: ids }, customer: customerId });
}

/* ───────────── clean-up ───────────── */

const SWEEP_EVERY_MS = 10 * 60 * 1000;
let lastSweep = 0;

/**
 * Deletes the files nobody sent within ORDER_UPLOADS.keepHours (a draft abandoned, a phone that never came back).
 * No scheduler needed: runs now and then when a file is uploaded, a few at a time. A file taken by an order that was
 * made after all (its entry left behind by a request that stopped halfway) only loses its entry — never the file.
 * → how many files were deleted
 */
export async function sweepExpiredOrderUploads({ force = false, limit = 25 } = {}) {
  if (!force && Date.now() - lastSweep < SWEEP_EVERY_MS) return 0;
  lastSweep = Date.now();

  const expired = await OrderUpload.find({ createdAt: { $lt: keptSince() } })
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();
  if (!expired.length) return 0;

  const claims = expired.filter((upload) => upload.claimedBy);
  const made = claims.length
    ? await Order.find({ $or: claims.map((upload) => ({ customer: upload.customer, draftId: upload.claimedBy })) })
        .select('customer draftId')
        .lean()
    : [];
  const madeKeys = new Set(made.map((order) => `${order.customer}:${order.draftId}`));
  const orphans = expired.filter((upload) => !(upload.claimedBy && madeKeys.has(`${upload.customer}:${upload.claimedBy}`)));

  await deleteMedia(orphans.map(assetOf));
  await OrderUpload.deleteMany({ _id: { $in: expired.map((upload) => upload._id) } });
  return orphans.length;
}
