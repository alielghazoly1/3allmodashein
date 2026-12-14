import { ACTIVITY, BATCH_STAGE, ORDER_STATUS as S, isReadyToBuy } from '@3allmoda/shared';
import { Batch } from '../../../models/Batch.js';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { logActivities, logActivity } from '../../../services/activity.js';
import { assertTransition, transitionMany } from '../../orders/order.service.js';

/**
 * GSH (shared batches.js): paid orders bought on SHEIN as one order (under one or several SHEIN numbers), then one bag
 * on its way here: its tracking number → Saudi Arabia → our warehouse, each step after the one before it.
 * Orders enter a GSH only from «تم التحقق من الدفع», split and priced by «مسؤول التقسيم» (shared isReadyToBuy), and
 * move to «اتطلب من شين»; taking one out (or deleting the GSH)
 * before the bag arrives puts it back where it was. The bag arriving moves all of its orders to «وصل المخزن».
 */

const DETAIL_FIELDS = ['shippingMethod', 'note', 'pieces', 'amountPaid', 'amountRemaining'];

/** The details as the form sent them: a field left empty is cleared. */
function detailsUpdate(details) {
  const set = {};
  const unset = {};
  for (const key of DETAIL_FIELDS) {
    if (details[key] === undefined) unset[key] = 1;
    else set[key] = details[key];
  }
  return { set, unset };
}

export async function findBatch(id) {
  const batch = await Batch.findById(id).lean();
  if (!batch) throw ApiError.notFound('الـ GSH دي مش موجودة');
  return batch;
}

/** isReadyToBuy (shared) as one query condition: the move itself never takes an order that lost it meanwhile. */
const READY_TO_BUY = { 'products.0': { $exists: true }, 'payment.orderPriceSar': { $type: 'number' }, 'payment.sarRate': { $type: 'number' } };

/**
 * Each order must still be «تم التحقق من الدفع», in no GSH, and split and priced — the others are named (the unsplit
 * ones apart: they wait for «مسؤول التقسيم», not for a refresh).
 */
async function assertOrdersReady(orderIds) {
  const orders = await Order.find({ _id: { $in: orderIds } }).select('code status batch products._id payment.orderPriceSar payment.sarRate').lean();
  const found = new Map(orders.map((order) => [String(order._id), order]));
  const list = orderIds.map((id) => found.get(id) ?? null);
  if (list.some((order) => !order)) throw ApiError.conflict('في طلب مبقاش موجود — حدّث الصفحة وجرب تاني', undefined, 'ORDERS_NOT_READY');

  const notReady = list.filter((order) => order.status !== S.PAYMENT_VERIFIED || order.batch).map((order) => order.code);
  if (notReady.length) {
    throw ApiError.conflict(
      `الطلبات دي مينفعش تدخل GSH — لازم تكون «تم التحقق من الدفع» ومش في GSH تانية: ${notReady.join('، ')}`,
      undefined,
      'ORDERS_NOT_READY',
    );
  }
  const notSplit = list.filter((order) => !isReadyToBuy(order)).map((order) => order.code);
  if (notSplit.length) {
    throw ApiError.conflict(
      `الطلبات دي لسه مسؤول التقسيم مقسّمهاش ومسعّرهاش (المنتجات وسعر الأوردر بالريال وسعر الريال) — مينفعش تتطلب قبلها: ${notSplit.join('، ')}`,
      undefined,
      'ORDERS_NOT_SPLIT',
    );
  }
}

/** Moves the ready orders into the GSH (one write), counts them on it and logs who did it on every order. */
async function moveIntoBatch(batch, orderIds, admin) {
  const { moved, skipped } = await transitionMany(orderIds, S.ORDERED, {
    admin,
    filter: { batch: { $exists: false }, ...READY_TO_BUY },
    set: { batch: batch._id },
  });
  if (moved.length) await Batch.updateOne({ _id: batch._id }, { $inc: { ordersCount: moved.length } });

  const orders = moved.length ? await Order.find({ _id: { $in: moved } }).select('customer').lean() : [];
  await logActivities(
    admin,
    ACTIVITY.ORDER_ORDERED,
    orders.map((order) => ({ order: order._id, customer: order.customer, batch: batch._id, details: { gsh: batch.number } })),
  );
  return { moved, skipped };
}

const CHANGED_MEANWHILE = 'الطلبات دي اتغيرت حالتها من شوية — حدّث الصفحة وجرب تاني';

/** A new GSH from paid orders. A number already in another GSH → 409 (models/Batch.js keeps each one unique). */
export async function createBatch(admin, { orderIds, numbers, ...details }) {
  assertTransition(S.PAYMENT_VERIFIED, S.ORDERED, admin);
  await assertOrdersReady(orderIds);

  const { set } = detailsUpdate(details);
  const batch = await Batch.create({ numbers, number: numbers[0], ...set, createdBy: admin._id, updatedBy: admin._id });
  const { moved, skipped } = await moveIntoBatch(batch, orderIds, admin);
  if (!moved.length) {
    await Batch.deleteOne({ _id: batch._id });
    throw ApiError.conflict(CHANGED_MEANWHILE, undefined, 'ORDERS_NOT_READY');
  }

  await logActivity(admin, ACTIVITY.BATCH_CREATED, { batch, details: { gsh: batch.number, orders: moved.length } });
  return { batch, moved, skipped };
}

/** More paid orders into a GSH whose bag hasn't arrived yet. */
export async function addOrders(admin, batchId, orderIds) {
  assertTransition(S.PAYMENT_VERIFIED, S.ORDERED, admin);
  const batch = await findBatch(batchId);
  if (batch.stage === BATCH_STAGE.ARRIVED) {
    throw ApiError.conflict('الباج بتاعة الـ GSH دي وصلت المخزن خلاص — اعمل GSH جديدة للطلبات دي');
  }
  await assertOrdersReady(orderIds);

  const { moved, skipped } = await moveIntoBatch(batch, orderIds, admin);
  if (!moved.length) throw ApiError.conflict(CHANGED_MEANWHILE, undefined, 'ORDERS_NOT_READY');
  await logActivity(admin, ACTIVITY.BATCH_ORDERS_ADDED, { batch, details: { gsh: batch.number, orders: moved.length } });
  return { moved, skipped };
}

/** Back to the customer's previous step (as if it never entered the GSH): status, its timeline row, the link. */
const LEAVE_BATCH = { $set: { status: S.PAYMENT_VERIFIED }, $unset: { batch: 1 }, $pull: { timeline: { status: S.ORDERED } } };

/** An order put in the wrong GSH: out again, while it is still on its way (not arrived). */
export async function removeOrder(admin, batchId, orderId) {
  const batch = await findBatch(batchId);
  const order = await Order.findOneAndUpdate({ _id: orderId, batch: batch._id, status: S.ORDERED }, LEAVE_BATCH, {
    projection: { customer: 1 },
  }).lean();
  if (!order) throw ApiError.conflict('الطلب ده مش في الـ GSH دي، أو وصل المخزن خلاص');

  await Batch.updateOne({ _id: batch._id, ordersCount: { $gt: 0 } }, { $inc: { ordersCount: -1 }, $set: { updatedBy: admin._id } });
  await logActivity(admin, ACTIVITY.ORDER_UNBATCHED, { order, customer: order.customer, batch, details: { gsh: batch.number } });
}

/** The SHEIN numbers of a GSH made before it could have several. */
const numbersOf = (batch) => (batch.numbers?.length ? batch.numbers : [batch.number]);

/** The GSH's numbers and details (a field sent empty is cleared). Only the names of the changed fields are logged. */
export async function updateBatch(admin, batchId, { numbers, ...details }) {
  const batch = await findBatch(batchId);
  const { set, unset } = detailsUpdate(details);

  const changed = [];
  if (numbers.join(' ') !== numbersOf(batch).join(' ')) changed.push('numbers');
  for (const key of DETAIL_FIELDS) if ((set[key] ?? null) !== (batch[key] ?? null)) changed.push(key);
  if (!changed.length) return;

  await Batch.updateOne(
    { _id: batch._id },
    { $set: { numbers, number: numbers[0], ...set, updatedBy: admin._id }, ...(Object.keys(unset).length && { $unset: unset }) },
    { runValidators: true },
  );
  await logActivity(admin, ACTIVITY.BATCH_UPDATED, { batch, details: { gsh: numbers[0], changed } });
}

/** The forwarder's tracking number (added a few days after the SHEIN order) — the bag is on its way. */
export async function setTracking(admin, batchId, { number, note }) {
  const batch = await findBatch(batchId);
  if (batch.stage === BATCH_STAGE.ARRIVED) throw ApiError.conflict('الباج دي وصلت المخزن خلاص');
  await Batch.updateOne(
    { _id: batch._id },
    {
      $set: {
        tracking: { number, ...(note && { note }), by: admin._id, at: new Date() },
        updatedBy: admin._id,
        ...(batch.stage === BATCH_STAGE.ORDERED && { stage: BATCH_STAGE.IN_TRANSIT }),
      },
    },
    { runValidators: true },
  );
  await logActivity(admin, ACTIVITY.BATCH_TRACKING, {
    batch,
    details: { gsh: batch.number, tracking: number, ...(batch.tracking?.number && { edited: true }) },
  });
}

/** The bag reached Saudi Arabia — only once it has its tracking number. */
export async function markInSaudi(admin, batchId) {
  const batch = await findBatch(batchId);
  if (batch.stage === BATCH_STAGE.ORDERED) throw ApiError.conflict('لازم الـ GSH ياخد رقم تراك الأول، وبعدين توصل السعودية', undefined, 'TRACKING_FIRST');
  if (batch.stage !== BATCH_STAGE.IN_TRANSIT) throw ApiError.conflict('الباج دي متسجلة إنها وصلت السعودية خلاص');

  const now = new Date();
  const updated = await Batch.updateOne(
    { _id: batch._id, stage: BATCH_STAGE.IN_TRANSIT },
    { $set: { stage: BATCH_STAGE.IN_SAUDI, saudiAt: now, saudiBy: admin._id, updatedBy: admin._id } },
  );
  if (!updated.matchedCount) throw ApiError.conflict('حالة الباج اتغيرت من شوية — حدّث الصفحة');
  await logActivity(admin, ACTIVITY.BATCH_IN_SAUDI, { batch, details: { gsh: batch.number } });
}

/** The bag reached our warehouse (from Saudi Arabia): every order of it still on its way moves to «وصل المخزن» at once. */
export async function markArrived(admin, batchId, { note }) {
  assertTransition(S.ORDERED, S.IN_WAREHOUSE, admin);
  const batch = await findBatch(batchId);
  if (batch.stage === BATCH_STAGE.ARRIVED) throw ApiError.conflict('الباج دي متسجلة إنها وصلت المخزن خلاص');
  if (batch.stage === BATCH_STAGE.ORDERED) throw ApiError.conflict('لازم الـ GSH ياخد رقم تراك الأول', undefined, 'TRACKING_FIRST');
  if (batch.stage !== BATCH_STAGE.IN_SAUDI) throw ApiError.conflict('الباج لازم تتأكد إنها وصلت السعودية الأول', undefined, 'SAUDI_FIRST');

  const waiting = await Order.find({ batch: batch._id, status: S.ORDERED }).select('_id').lean();
  const { moved } = await transitionMany(
    waiting.map((order) => String(order._id)),
    S.IN_WAREHOUSE,
    { admin, note, filter: { batch: batch._id } },
  );
  await Batch.updateOne(
    { _id: batch._id, stage: BATCH_STAGE.IN_SAUDI },
    { $set: { stage: BATCH_STAGE.ARRIVED, arrivedAt: new Date(), arrivedBy: admin._id, updatedBy: admin._id } },
  );

  const orders = moved.length ? await Order.find({ _id: { $in: moved } }).select('customer').lean() : [];
  await logActivities(
    admin,
    ACTIVITY.ORDER_ARRIVED,
    orders.map((order) => ({ order: order._id, customer: order.customer, batch: batch._id, details: { gsh: batch.number, ...(note && { note }) } })),
  );
  await logActivity(admin, ACTIVITY.BATCH_ARRIVED, { batch, details: { gsh: batch.number, orders: moved.length } });
  return { moved: moved.length };
}

/** A GSH made by mistake: its orders go back to «تم التحقق من الدفع» — only while none of them moved on. */
export async function deleteBatch(admin, batchId) {
  const batch = await findBatch(batchId);
  if (batch.stage === BATCH_STAGE.ARRIVED) throw ApiError.conflict('الباج بتاعة الـ GSH دي وصلت المخزن — مينفعش تتمسح');
  if (await Order.exists({ batch: batch._id, status: { $ne: S.ORDERED } })) {
    throw ApiError.conflict('في طلبات من الـ GSH دي وصلت المخزن خلاص — مينفعش تتمسح');
  }

  const orders = await Order.find({ batch: batch._id }).select('customer').lean();
  await Order.updateMany({ batch: batch._id, status: S.ORDERED }, LEAVE_BATCH);
  await Batch.deleteOne({ _id: batch._id });

  await logActivities(
    admin,
    ACTIVITY.ORDER_UNBATCHED,
    orders.map((order) => ({ order: order._id, customer: order.customer, details: { gsh: batch.number } })),
  );
  await logActivity(admin, ACTIVITY.BATCH_DELETED, { details: { gsh: batch.number, orders: orders.length } });
}
