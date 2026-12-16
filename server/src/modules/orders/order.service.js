import crypto from 'node:crypto';
import { ORDER_CODE, ORDER_STATUS, previousStatus, statusLabel, transitionPermission } from '@3allmoda/shared';
import { Order } from '../../models/Order.js';
import { Customer } from '../../models/Customer.js';
import { ApiError } from '../../core/ApiError.js';
import { logger } from '../../config/logger.js';

const S = ORDER_STATUS;

/** 3M-K7Q2M9 — random, not guessable, easy to read over the phone. */
export function generateOrderCode() {
  const { prefix, alphabet, length } = ORDER_CODE;
  let code = prefix;
  for (let i = 0; i < length; i += 1) code += alphabet[crypto.randomInt(alphabet.length)];
  return code;
}

/**
 * A new order, waiting for its payment to be checked.
 *   request — what the customer wrote + their photos / voice note (the page since the free text box)
 *   note    — orders sent from a page opened before it (links typed one by one + notes)
 *   draftId — made by the customer's page: the same draft can never become two orders (unique per customer)
 *   address — where to ship it; also kept on the customer, so their next order starts with it
 */
export async function createOrder({ customerId, links, note, request, receipt, draftId, address }) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const order = await Order.create({
        code: generateOrderCode(),
        customer: customerId,
        links,
        ...(request && { request }),
        note,
        ...(draftId && { draftId }),
        ...(address && { address }),
        receipt,
        status: S.PENDING,
        timeline: [{ status: S.PENDING }],
      });
      if (address) await rememberAddress(customerId, address);
      return order;
    } catch (err) {
      if (err?.code === 11000 && err.keyPattern?.code) continue; // code collision → retry
      throw err;
    }
  }
  throw new Error('Could not generate a unique order code');
}

/** The next order starts with this address (a convenience: never fails the order that was just made). */
export async function rememberAddress(customerId, { governorate, area, details }) {
  try {
    await Customer.updateOne({ _id: customerId }, { $set: { address: { governorate, area, details } } });
  } catch (err) {
    logger.warn({ err }, 'Could not remember the customer address');
  }
}

/** Throws unless `admin` is allowed to move an order from `from` to `to`. */
export function assertTransition(from, to, admin) {
  const permission = transitionPermission(from, to);
  if (!permission) {
    throw ApiError.conflict(`مينفعش ننقل الطلب من «${statusLabel(from, { team: true })}» إلى «${statusLabel(to, { team: true })}»`);
  }
  if (!admin.can(permission)) throw ApiError.forbidden('المرحلة دي مش من صلاحياتك');
}

/** isReadyToBuy (shared) as one query condition. */
export const PRICED_FIELDS = Object.freeze({
  'payment.orderPriceSar': { $type: 'number' },
  'payment.sarRate': { $type: 'number' },
  'payment.itemsCount': { $type: 'number' },
});

/**
 * An order «مسؤول التسعير» priced before its payment was confirmed moves on to «في انتظار الطلب من شي إن» as soon as
 * it is confirmed — its «التسعير» step written for whoever priced it (`pricedBy`). One conditional write: it only
 * happens to an order still waiting for its pricing and priced in full, never twice. → true when it moved.
 */
export async function settlePriced(orderId, pricedBy) {
  const moved = await Order.updateOne(
    { _id: orderId, status: S.PAYMENT_VERIFIED, ...PRICED_FIELDS },
    { $set: { status: S.PRICED }, $push: { timeline: { status: S.PRICED, by: pricedBy, at: new Date() } } },
  );
  return moved.modifiedCount > 0;
}

/**
 * Moves an order to `to` and records it in the timeline — atomically.
 * The update only matches if the order is still in the status we checked, so
 * two admins clicking at the same moment can never apply the same step twice.
 */
export async function transitionOrder(order, to, { admin, note, set = {}, push = {} }) {
  assertTransition(order.status, to, admin);

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status },
    {
      $set: { ...set, status: to },
      $push: { ...push, timeline: { status: to, note, by: admin._id, at: new Date() } },
    },
    { returnDocument: 'after', runValidators: true },
  );

  if (!updated) throw ApiError.conflict('حالة الطلب اتغيرت من شوية، حدّث الصفحة وحاول تاني', undefined, 'ORDER_CHANGED');
  return updated;
}

/**
 * The same step for many orders at once (bulk actions: the courier picked up 30 orders, a GSH bag arrived…).
 * One write for all of them; each order only moves if it is still in the status the step starts from, so an order
 * someone else moved meanwhile is reported instead of being moved twice.
 *   → { moved: [order ids], skipped: [order ids] }
 */
export async function transitionMany(ids, to, { admin, note, filter = {}, set = {} }) {
  const from = previousStatus(to);
  assertTransition(from, to, admin);
  if (!ids.length) return { moved: [], skipped: [] };

  const at = new Date(); // marks this step: finds exactly the orders this request moved
  await Order.updateMany(
    { _id: { $in: ids }, status: from, ...filter },
    { $set: { ...set, status: to }, $push: { timeline: { status: to, note, by: admin._id, at } } },
    { runValidators: true },
  );
  const moved = await Order.find({ _id: { $in: ids }, timeline: { $elemMatch: { status: to, by: admin._id, at } } })
    .select('_id')
    .lean();
  const movedIds = new Set(moved.map((order) => String(order._id)));
  return { moved: [...movedIds], skipped: ids.map(String).filter((id) => !movedIds.has(id)) };
}

/** The customer uploads a new receipt after a rejection → back to "pending". */
export async function resubmitReceipt(order, receipt) {
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: S.REJECTED },
    {
      $set: { status: S.PENDING, receipt },
      $unset: { 'payment.rejectionReason': 1 },
      $push: {
        previousReceipts: order.receipt,
        timeline: { status: S.PENDING, note: 'تم رفع وصل دفع جديد', at: new Date() },
      },
    },
    { returnDocument: 'after', runValidators: true },
  );

  if (!updated) throw ApiError.conflict('الطلب ده مش محتاج وصل جديد');
  return updated;
}
