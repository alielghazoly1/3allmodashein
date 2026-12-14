import mongoose from 'mongoose';
import { ACTIVITY, SHORTAGE_LIMITS, SHORTAGE_STATUSES, canReportShortage } from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { logActivity } from '../../../services/activity.js';
import { imageRef } from '../../../services/requestImages.js';

/**
 * «النواقص» (packages/shared/src/shortages.js) and the customer's photos tied to product links — team only.
 * Every change is one atomic update (two members at once never undo each other), and is logged with who did it.
 */

async function orderFor(id, select) {
  const order = await Order.findById(id).select(`status customer ${select}`).lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  return order;
}

const shortageGone = () => ApiError.notFound('النقص ده مبقاش موجود — حدّث الصفحة', undefined, 'SHORTAGE_GONE');

/** A new shortage: `product` must be one of the order's products (none: something not in the list). */
export async function addShortage({ orderId, admin, product, what, qty }) {
  const order = await orderFor(orderId, 'products._id products.link shortages._id');
  if (!canReportShortage(order.status)) {
    throw ApiError.conflict('النواقص بتتسجل من أول ما الطلب يوصل المخزن', undefined, 'SHORTAGE_TOO_EARLY');
  }
  const item = product ? (order.products ?? []).find((entry) => String(entry._id) === product) : null;
  if (product && !item) {
    const message = 'المنتج ده مبقاش في منتجات الطلب — حدّث الصفحة واختار تاني';
    throw new ApiError(422, message, [{ field: 'product', message }], 'VALIDATION_ERROR');
  }

  const entry = { _id: new mongoose.Types.ObjectId(), what, qty, by: admin._id, at: new Date(), ...(item && { product: item._id, ...(item.link && { productLink: item.link }) }) };
  const updated = await Order.updateOne(
    { _id: order._id, status: { $in: SHORTAGE_STATUSES }, [`shortages.${SHORTAGE_LIMITS.maxPerOrder - 1}`]: { $exists: false } },
    { $push: { shortages: entry }, $inc: { openShortages: 1 } },
    { runValidators: true },
  );
  if (!updated.modifiedCount) {
    throw ApiError.conflict(`أقصى عدد ${SHORTAGE_LIMITS.maxPerOrder} نقص في الطلب الواحد — امسح القديم اللي اتسجل بالغلط`, undefined, 'SHORTAGE_LIMIT');
  }
  await logActivity(admin, ACTIVITY.SHORTAGE_ADDED, { order, customer: order.customer, details: { what, qty } });
}

/** Settled (with how), or opened again. */
export async function resolveShortage({ orderId, shortageId, admin, resolved, resolution }) {
  const order = await orderFor(orderId, 'shortages');
  const shortage = (order.shortages ?? []).find((entry) => String(entry._id) === shortageId);
  if (!shortage) throw shortageGone();
  const open = !shortage.resolvedAt;
  if (!resolved && open) return; // already open

  const match = { _id: order._id, shortages: { $elemMatch: { _id: shortage._id, resolvedAt: open ? { $exists: false } : { $exists: true } } } };
  const update = resolved
    ? {
        $set: { 'shortages.$.resolution': resolution, 'shortages.$.resolvedBy': admin._id, 'shortages.$.resolvedAt': new Date() },
        ...(open && { $inc: { openShortages: -1 } }),
      }
    : { $unset: { 'shortages.$.resolution': 1, 'shortages.$.resolvedBy': 1, 'shortages.$.resolvedAt': 1 }, $inc: { openShortages: 1 } };
  const updated = await Order.updateOne(match, update, { runValidators: true });
  if (!updated.modifiedCount) throw ApiError.conflict('حد تاني غيّر النقص ده من شوية — حدّث الصفحة', undefined, 'SHORTAGE_CHANGED');

  await logActivity(admin, resolved ? ACTIVITY.SHORTAGE_RESOLVED : ACTIVITY.SHORTAGE_REOPENED, {
    order,
    customer: order.customer,
    details: { what: shortage.what, ...(resolved && { resolution }) },
  });
}

/** A shortage written by mistake. */
export async function removeShortage({ orderId, shortageId, admin }) {
  const order = await orderFor(orderId, 'shortages');
  const shortage = (order.shortages ?? []).find((entry) => String(entry._id) === shortageId);
  if (!shortage) throw shortageGone();
  const open = !shortage.resolvedAt;

  const updated = await Order.updateOne(
    { _id: order._id, shortages: { $elemMatch: { _id: shortage._id, resolvedAt: open ? { $exists: false } : { $exists: true } } } },
    { $pull: { shortages: { _id: shortage._id } }, ...(open && { $inc: { openShortages: -1 } }) },
  );
  if (!updated.modifiedCount) throw ApiError.conflict('حد تاني غيّر النقص ده من شوية — حدّث الصفحة', undefined, 'SHORTAGE_CHANGED');
  await logActivity(admin, ACTIVITY.SHORTAGE_REMOVED, { order, customer: order.customer, details: { what: shortage.what } });
}

/* ───────────── the customer's photos ↔ product links ───────────── */

/** A photo the customer sent, tied to the SHEIN link of the product it shows — or untied (`link` null). */
export async function linkRequestImage({ orderId, ref, admin, link }) {
  const order = await orderFor(orderId, 'request.attachments.kind request.attachments.publicId request.attachments.link');
  const attachments = order.request?.attachments ?? [];
  const index = attachments.findIndex((item) => item.kind === 'image' && imageRef(item) === ref);
  if (index === -1) throw ApiError.notFound('الصورة دي مبقتش في الطلب — حدّث الصفحة', undefined, 'IMAGE_GONE');
  if ((attachments[index].link ?? null) === link) return;

  const path = `request.attachments.${index}`;
  const updated = await Order.updateOne(
    { _id: order._id, [`${path}.publicId`]: attachments[index].publicId },
    link ? { $set: { [`${path}.link`]: link, [`${path}.linkedBy`]: admin._id, [`${path}.linkedAt`]: new Date() } } : { $unset: { [`${path}.link`]: 1, [`${path}.linkedBy`]: 1, [`${path}.linkedAt`]: 1 } },
  );
  if (!updated.modifiedCount) throw ApiError.conflict('العميل غيّر صور الطلب من شوية — حدّث الصفحة', undefined, 'IMAGE_GONE');
  await logActivity(admin, ACTIVITY.PHOTO_LINKED, { order, customer: order.customer, details: { linked: Boolean(link) } });
}
