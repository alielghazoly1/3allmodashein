import { STAFF_UPLOADS } from '@3allmoda/shared';
import { StaffUpload } from '../../../models/StaffUpload.js';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { deleteImages, imageUrl, uploadImage } from '../../../services/storage.js';

/**
 * Photos a team member adds while preparing an order's products (models/StaffUpload.js): stored the moment they are
 * picked, taken by the order when the list is saved, deleted when nobody saves them.
 */

const FOLDERS = { product: 'orders/team-products' };
const HOUR = 60 * 60 * 1000;
const keptSince = () => new Date(Date.now() - STAFF_UPLOADS.keepHours * HOUR);

/** What the editor needs to show a stored photo (signed links — the file itself stays private). */
export const toStaffUpload = (upload) => ({
  id: String(upload._id),
  purpose: upload.purpose,
  url: imageUrl(upload.media, 'full'),
  thumbUrl: imageUrl(upload.media, 'thumb'),
  width: upload.media.width ?? null,
  height: upload.media.height ?? null,
});

const pickMedia = ({ publicId, version, format, width, height, bytes }) => ({ publicId, version, format, width, height, bytes });

export async function storeStaffUpload({ adminId, purpose, file }) {
  const pending = await StaffUpload.countDocuments({ admin: adminId, createdAt: { $gte: keptSince() } });
  if (pending >= STAFF_UPLOADS.maxPending) {
    throw ApiError.tooMany('رفعت صور كتير من غير ما تحفظها — احفظ المنتجات الأول، أو شيل الصور اللي مش محتاجها', 'TOO_MANY_UPLOADS');
  }
  const stored = await uploadImage(file.buffer, { folder: FOLDERS[purpose] });
  try {
    return await StaffUpload.create({ admin: adminId, purpose, media: pickMedia(stored) });
  } catch (err) {
    await deleteImages([stored.publicId]);
    throw err;
  }
}

/** Taken off the editor before saving: deleted at once (unless a save is using it right now). */
export async function discardStaffUpload({ adminId, uploadId }) {
  const upload = await StaffUpload.findOneAndDelete({ _id: uploadId, admin: adminId, claimedFor: { $exists: false } }).lean();
  if (upload) await deleteImages([upload.media.publicId]);
}

/**
 * Takes this member's photos `ids` for the order being saved (`orderId`) → Map(id → media) of the ones found.
 * Saving the same order again takes the same photos again; another order's save can't take them.
 */
export async function claimStaffUploads({ adminId, orderId, ids }) {
  if (!ids.length) return new Map();
  await StaffUpload.updateMany(
    { _id: { $in: ids }, admin: adminId, $or: [{ claimedFor: { $exists: false } }, { claimedFor: orderId }] },
    { $set: { claimedFor: orderId } },
  );
  const claimed = await StaffUpload.find({ _id: { $in: ids }, admin: adminId, claimedFor: orderId }).lean();
  return new Map(claimed.map((upload) => [String(upload._id), upload.media]));
}

/** The save failed: the photos can be saved again (or taken off the editor). */
export function releaseStaffUploads({ adminId, orderId }) {
  return StaffUpload.updateMany({ admin: adminId, claimedFor: orderId }, { $unset: { claimedFor: 1 } });
}

/** The order keeps the photos: their entries go. */
export function consumeStaffUploads(ids) {
  return ids.length ? StaffUpload.deleteMany({ _id: { $in: ids } }) : null;
}

/* ───────────── clean-up ───────────── */

const SWEEP_EVERY_MS = 10 * 60 * 1000;
let lastSweep = 0;

/**
 * Deletes the photos nobody saved within STAFF_UPLOADS.keepHours (an editor closed without saving). Runs now and then
 * when a photo is uploaded, a few at a time. A photo an order kept after all (its entry left behind by a request that
 * stopped halfway) only loses its entry — never the file. → how many files were deleted
 */
export async function sweepExpiredStaffUploads({ force = false, limit = 25 } = {}) {
  if (!force && Date.now() - lastSweep < SWEEP_EVERY_MS) return 0;
  lastSweep = Date.now();

  const expired = await StaffUpload.find({ createdAt: { $lt: keptSince() } })
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();
  if (!expired.length) return 0;

  const kept = await Promise.all(
    expired.map((upload) =>
      upload.claimedFor ? Order.exists({ _id: upload.claimedFor, 'products.images.publicId': upload.media.publicId }) : null,
    ),
  );
  const orphans = expired.filter((_upload, index) => !kept[index]);

  await deleteImages(orphans.map((upload) => upload.media.publicId));
  await StaffUpload.deleteMany({ _id: { $in: expired.map((upload) => upload._id) } });
  return orphans.length;
}
