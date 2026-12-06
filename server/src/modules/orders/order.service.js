import crypto from 'node:crypto';
import { ORDER_CODE, ORDER_STATUS, STATUS_META, transitionPermission } from '@3allmoda/shared';
import { Order } from '../../models/Order.js';
import { ApiError } from '../../core/ApiError.js';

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
 */
export async function createOrder({ customerId, links, note, request, receipt, draftId }) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await Order.create({
        code: generateOrderCode(),
        customer: customerId,
        links,
        ...(request && { request }),
        note,
        ...(draftId && { draftId }),
        receipt,
        status: S.PENDING,
        timeline: [{ status: S.PENDING }],
      });
    } catch (err) {
      if (err?.code === 11000 && err.keyPattern?.code) continue; // code collision → retry
      throw err;
    }
  }
  throw new Error('Could not generate a unique order code');
}

/** Throws unless `admin` is allowed to move an order from `from` to `to`. */
export function assertTransition(from, to, admin) {
  const permission = transitionPermission(from, to);
  if (!permission) {
    throw ApiError.conflict(`مينفعش ننقل الطلب من «${STATUS_META[from]?.label}» إلى «${STATUS_META[to]?.label}»`);
  }
  if (!admin.can(permission)) throw ApiError.forbidden('المرحلة دي مش من صلاحياتك');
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

  if (!updated) throw ApiError.conflict('حالة الطلب اتغيرت من شوية، حدّث الصفحة وحاول تاني');
  return updated;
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
