import mongoose from 'mongoose';
import { ACTIVITY, SHORTAGE_LIMITS, SHORTAGE_STATUSES, canDeleteShortage, canReportShortage } from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { logActivity } from '../../../services/activity.js';

/**
 * «النواقص» (packages/shared/src/shortages.js) — team only, for anyone working in the company.
 * Every change is one atomic update that also keeps the order's counts (open / settled) — two members at once never
 * undo each other — and is logged with who did it.
 */

async function orderFor(id, select) {
  const order = await Order.findById(id).select(`status customer ${select}`).lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  return order;
}

const shortageGone = () => ApiError.notFound('النقص ده مبقاش موجود — حدّث الصفحة', undefined, 'SHORTAGE_GONE');

/** A new shortage: what is missing, how many pieces. */
export async function addShortage({ orderId, admin, what, qty }) {
  const order = await orderFor(orderId, 'shortages._id');
  if (!canReportShortage(order.status)) {
    throw ApiError.conflict('النواقص بتتسجل من أول ما الطلب يوصل المخزن', undefined, 'SHORTAGE_TOO_EARLY');
  }

  const entry = { _id: new mongoose.Types.ObjectId(), what, qty, by: admin._id, at: new Date() };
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
        ...(open && { $inc: { openShortages: -1, resolvedShortages: 1 } }),
      }
    : {
        $unset: { 'shortages.$.resolution': 1, 'shortages.$.resolvedBy': 1, 'shortages.$.resolvedAt': 1 },
        $inc: { openShortages: 1, resolvedShortages: -1 },
      };
  const updated = await Order.updateOne(match, update, { runValidators: true });
  if (!updated.modifiedCount) throw ApiError.conflict('حد تاني غيّر النقص ده من شوية — حدّث الصفحة', undefined, 'SHORTAGE_CHANGED');

  await logActivity(admin, resolved ? ACTIVITY.SHORTAGE_RESOLVED : ACTIVITY.SHORTAGE_REOPENED, {
    order,
    customer: order.customer,
    details: { what: shortage.what, ...(resolved && { resolution }) },
  });
}

/** A shortage written by mistake — by whoever wrote it, or the owner (the others settle it instead). */
export async function removeShortage({ orderId, shortageId, admin }) {
  const order = await orderFor(orderId, 'shortages');
  const shortage = (order.shortages ?? []).find((entry) => String(entry._id) === shortageId);
  if (!shortage) throw shortageGone();
  if (!canDeleteShortage({ id: String(admin._id), roles: admin.roles }, { byId: shortage.by })) {
    throw ApiError.forbidden('النقص ده يمسحه اللي سجّله أو المالك بس — لو اتحل اكتب اتحل إزاي', 'NOT_YOUR_SHORTAGE');
  }
  const open = !shortage.resolvedAt;

  const updated = await Order.updateOne(
    { _id: order._id, shortages: { $elemMatch: { _id: shortage._id, resolvedAt: open ? { $exists: false } : { $exists: true } } } },
    { $pull: { shortages: { _id: shortage._id } }, $inc: open ? { openShortages: -1 } : { resolvedShortages: -1 } },
  );
  if (!updated.modifiedCount) throw ApiError.conflict('حد تاني غيّر النقص ده من شوية — حدّث الصفحة', undefined, 'SHORTAGE_CHANGED');
  await logActivity(admin, ACTIVITY.SHORTAGE_REMOVED, { order, customer: order.customer, details: { what: shortage.what } });
}
