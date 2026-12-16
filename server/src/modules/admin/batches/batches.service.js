import mongoose from 'mongoose';
import { ACTIVITY, BATCH_STAGE, GSH, ORDER_STATUS as S, giftCardHint, purchasesTotalSar } from '@3allmoda/shared';
import { Batch } from '../../../models/Batch.js';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { SECRET, lookup, seal, tryOpen } from '../../../core/secrets.js';
import { logActivities, logActivity } from '../../../services/activity.js';
import { PRICED_FIELDS, assertTransition, transitionMany } from '../../orders/order.service.js';

/**
 * GSH (shared batches.js): paid orders bought on SHEIN as one order (under one or several SHEIN numbers), then one bag
 * on its way here: its tracking number → Saudi Arabia → our warehouse, each step after the one before it.
 * Orders enter a GSH only from «في انتظار الطلب من شي إن» (status «priced»: «مسؤول التسعير» saved its pricing) and
 * move to «اتطلب من شي إن»; taking one out (or deleting the GSH) before the bag arrives puts it back where it was. The
 * bag arriving moves all of its orders to «في انتظار الفرز».
 */

const DETAIL_FIELDS = ['shippingMethod', 'note'];
const STALE_FORM = 'حد عدّل الـ GSH دي من شوية — حدّث الصفحة وجرب تاني';
const { ObjectId } = mongoose.Types;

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

/** The SHEIN numbers of a GSH, each with its riyals and card (one made before them: its numbers alone). */
export const purchasesOf = (batch) =>
  batch.purchases?.length ? batch.purchases : (batch.numbers?.length ? batch.numbers : [batch.number]).map((number) => ({ number }));

/** A gift card as kept: sealed, its last 4 to show, its fingerprint to find it by. */
const cardFields = (card) => ({ card: seal(card, SECRET.giftCard), cardHint: giftCardHint(card), cardLookup: lookup(card, SECRET.giftCardLookup) });

/**
 * The rows as the form sent them → as kept. A row of the GSH (`id`) keeps its card unless another is written (or
 * null: taken off). An id the GSH doesn't have means the form is older than the GSH → 409.
 */
function toPurchases(rows, saved = []) {
  const byId = new Map(saved.filter((row) => row._id).map((row) => [String(row._id), row]));
  return rows.map((row) => {
    const before = row.id ? byId.get(row.id) : null;
    if (row.id && !before) throw ApiError.conflict(STALE_FORM, undefined, 'BATCH_CHANGED');
    const keep = before?.card && row.card === undefined;
    return {
      _id: before?._id ?? new ObjectId(),
      number: row.number,
      amountSar: row.amountSar,
      ...(keep && { card: before.card, cardHint: before.cardHint, cardLookup: before.cardLookup }),
      ...(row.card && cardFields(row.card)),
    };
  });
}

/** Did the numbers, their riyals or their cards change? (a card retyped the same is no change) */
const purchasesChanged = (before, after) =>
  before.length !== after.length ||
  before.some(
    (row, index) => row.number !== after[index].number || (row.amountSar ?? null) !== (after[index].amountSar ?? null) || (row.cardLookup ?? null) !== (after[index].cardLookup ?? null),
  );

/** Each SHEIN number belongs to one GSH: the rows whose number another GSH has → 409, each on its row. */
async function assertNumbersFree(numbers, batchId) {
  const others = await Batch.find({ numbers: { $in: numbers }, ...(batchId && { _id: { $ne: batchId } }) })
    .select('number numbers')
    .lean();
  if (!others.length) return;
  const owner = new Map(others.flatMap((other) => (other.numbers?.length ? other.numbers : [other.number]).map((number) => [number, other.number])));
  const details = numbers
    .map((number, index) => (owner.has(number) ? { field: `purchases.${index}.number`, message: `الرقم ده متسجل في GSH ${owner.get(number)}` } : null))
    .filter(Boolean);
  throw ApiError.conflict(details[0].message, details, 'DUPLICATE');
}

export async function findBatch(id) {
  const batch = await Batch.findById(id).lean();
  if (!batch) throw ApiError.notFound('الـ GSH دي مش موجودة');
  return batch;
}

/**
 * Each order must still be «في انتظار الطلب من شي إن» and in no GSH — the others are named (the unpriced ones apart:
 * they wait for «مسؤول التسعير», not for a refresh).
 */
async function assertOrdersReady(orderIds) {
  const orders = await Order.find({ _id: { $in: orderIds } }).select('code status batch').lean();
  const found = new Map(orders.map((order) => [String(order._id), order]));
  const list = orderIds.map((id) => found.get(id) ?? null);
  if (list.some((order) => !order)) throw ApiError.conflict('في طلب مبقاش موجود — حدّث الصفحة وجرب تاني', undefined, 'ORDERS_NOT_READY');

  const unpriced = list.filter((order) => order.status === S.PAYMENT_VERIFIED).map((order) => order.code);
  if (unpriced.length) {
    throw ApiError.conflict(
      `الطلبات دي لسه مسؤول التسعير مسعّرهاش (سعر الأوردر بالريال وسعر الريال وعدد المنتجات) — مينفعش تتطلب قبلها: ${unpriced.join('، ')}`,
      undefined,
      'ORDERS_NOT_PRICED',
    );
  }
  const notReady = list.filter((order) => order.status !== S.PRICED || order.batch).map((order) => order.code);
  if (notReady.length) {
    throw ApiError.conflict(
      `الطلبات دي مينفعش تدخل GSH — لازم تكون «في انتظار الطلب من شي إن» ومش في GSH تانية: ${notReady.join('، ')}`,
      undefined,
      'ORDERS_NOT_READY',
    );
  }
}

/** Moves the ready orders into the GSH (one write), counts them on it and logs who did it on every order. */
async function moveIntoBatch(batch, orderIds, admin) {
  const { moved, skipped } = await transitionMany(orderIds, S.ORDERED, {
    admin,
    filter: { batch: { $exists: false }, ...PRICED_FIELDS },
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

/**
 * A new GSH from priced orders: its SHEIN numbers, each with its riyals and gift card. A number already in another
 * GSH → 409 on its row (models/Batch.js keeps each one unique, even when two are made at the same moment).
 */
export async function createBatch(admin, { orderIds, purchases: rows, ...details }) {
  assertTransition(S.PRICED, S.ORDERED, admin);
  await assertOrdersReady(orderIds);
  const purchases = toPurchases(rows.map((row) => ({ ...row, id: undefined })));
  const numbers = purchases.map((row) => row.number);
  await assertNumbersFree(numbers);

  const { set } = detailsUpdate(details);
  const batch = await Batch.create({ purchases, numbers, number: numbers[0], ...set, rev: 0, createdBy: admin._id, updatedBy: admin._id });
  const { moved, skipped } = await moveIntoBatch(batch, orderIds, admin);
  if (!moved.length) {
    await Batch.deleteOne({ _id: batch._id });
    throw ApiError.conflict(CHANGED_MEANWHILE, undefined, 'ORDERS_NOT_READY');
  }

  await logActivity(admin, ACTIVITY.BATCH_CREATED, { batch, details: { gsh: batch.number, orders: moved.length, sar: purchasesTotalSar(purchases) } });
  return { batch, moved, skipped };
}

/** More paid orders into a GSH whose bag hasn't arrived yet. */
export async function addOrders(admin, batchId, orderIds) {
  assertTransition(S.PRICED, S.ORDERED, admin);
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

/** Back to «في انتظار الطلب من شي إن» (as if it never entered the GSH): status, its timeline row, the link. */
const LEAVE_BATCH = { $set: { status: S.PRICED }, $unset: { batch: 1 }, $pull: { timeline: { status: S.ORDERED } } };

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

/** The version a form started from, as a filter (a GSH made before versions counts as 0). */
const atRev = (rev) => (rev === 0 ? { $or: [{ rev: 0 }, { rev: { $exists: false } }] } : { rev });

/**
 * The GSH's numbers, their riyals and cards, and its details (a field sent empty is cleared) — only from the version
 * the form started from (`rev`): someone else's save in the meantime → 409, never overwritten. The log names the
 * changed fields, with the paid riyals when they changed (for the people who see money).
 */
export async function updateBatch(admin, batchId, { purchases: rows, rev, ...details }) {
  const batch = await findBatch(batchId);
  if ((batch.rev ?? 0) !== rev) throw ApiError.conflict(STALE_FORM, undefined, 'BATCH_CHANGED');
  const before = purchasesOf(batch);
  const purchases = toPurchases(rows, batch.purchases ?? []);
  const numbers = purchases.map((row) => row.number);
  const { set, unset } = detailsUpdate(details);

  const changed = [];
  if (purchasesChanged(before, purchases)) changed.push('purchases');
  for (const key of DETAIL_FIELDS) if ((set[key] ?? null) !== (batch[key] ?? null)) changed.push(key);
  if (!changed.length) return;
  await assertNumbersFree(numbers, batch._id);

  const result = await Batch.updateOne(
    { _id: batch._id, ...atRev(rev) },
    {
      $set: { purchases, numbers, number: numbers[0], ...set, updatedBy: admin._id },
      $inc: { rev: 1 },
      ...(Object.keys(unset).length && { $unset: unset }),
    },
    { runValidators: true },
  );
  if (!result.matchedCount) throw ApiError.conflict(STALE_FORM, undefined, 'BATCH_CHANGED');

  const [sarBefore, sar] = [purchasesTotalSar(before), purchasesTotalSar(purchases)];
  await logActivity(admin, ACTIVITY.BATCH_UPDATED, {
    batch,
    details: { gsh: numbers[0], changed, ...(sar !== sarBefore && { sar, sarBefore }) },
  });
}

/**
 * The gift cards of a GSH, readable — for the GSH team and the people who see money, and logged each time (who saw
 * them, when). A card saved before JWT_ADMIN_SECRET changed can't be read any more: `card` null.
 */
export async function revealCards(admin, batchId) {
  const batch = await findBatch(batchId);
  const cards = purchasesOf(batch)
    .filter((row) => row.card)
    .map((row) => ({ id: String(row._id), number: row.number, card: tryOpen(row.card, SECRET.giftCard) }));
  if (cards.length) await logActivity(admin, ACTIVITY.GIFT_CARD_REVEALED, { batch, details: { gsh: batch.number, cards: cards.length } });
  return cards;
}

/* ───────── tracking numbers: several per GSH (one per box, or per leg of the way) ───────── */

const trackingsOf = (batch) => batch.trackings ?? [];
const ARRIVED_ALREADY = 'الباج دي وصلت المخزن خلاص — التراك بتاعها بيفضل زي ما هو في السجل';

/** Numbers this GSH already has → 422 on their rows (the form shows each one where it was typed). */
function assertNewTrackings(batch, numbers, field = (index) => `numbers.${index}`, except = null) {
  const have = new Set(trackingsOf(batch).filter((entry) => String(entry._id) !== except).map((entry) => entry.number));
  const details = numbers
    .map((number, index) => (have.has(number) ? { field: field(index), message: 'الرقم ده متسجل على الـ GSH دي خلاص' } : null))
    .filter(Boolean);
  if (details.length) throw ApiError.unprocessable(details[0].message, details);
}

/** The first tracking number puts the bag on its way (only if it still has one when this runs). */
const startJourney = (batchId) =>
  Batch.updateOne({ _id: batchId, stage: BATCH_STAGE.ORDERED, 'trackings.0': { $exists: true } }, { $set: { stage: BATCH_STAGE.IN_TRANSIT } });

/**
 * One tracking number or several from the forwarder — until the bag reaches our warehouse. The first one puts it on
 * its way. Added in one write that checks again what was checked before (two people adding at once never makes a
 * number twice, or more than GSH.maxTrackings).
 */
export async function addTrackings(admin, batchId, { numbers, note }) {
  const batch = await findBatch(batchId);
  if (batch.stage === BATCH_STAGE.ARRIVED) throw ApiError.conflict(ARRIVED_ALREADY);
  assertNewTrackings(batch, numbers);
  if (trackingsOf(batch).length + numbers.length > GSH.maxTrackings) {
    throw ApiError.unprocessable(`أقصى عدد ${GSH.maxTrackings} رقم تراك في الـ GSH الواحدة`, [{ field: 'numbers', message: `أقصى عدد ${GSH.maxTrackings} رقم تراك` }]);
  }

  const at = new Date();
  const entries = numbers.map((number) => ({ _id: new ObjectId(), number, ...(note && { note }), by: admin._id, at }));
  const result = await Batch.updateOne(
    {
      _id: batch._id,
      stage: { $ne: BATCH_STAGE.ARRIVED },
      'trackings.number': { $nin: numbers },
      [`trackings.${GSH.maxTrackings - numbers.length}`]: { $exists: false },
    },
    { $push: { trackings: { $each: entries } }, $set: { updatedBy: admin._id } },
    { runValidators: true },
  );
  if (!result.matchedCount) throw ApiError.conflict(STALE_FORM, undefined, 'BATCH_CHANGED');
  await startJourney(batch._id);

  await logActivity(admin, ACTIVITY.BATCH_TRACKING, { batch, details: { gsh: batch.number, tracking: numbers.join('، ') } });
}

function findTracking(batch, trackingId) {
  const entry = trackingsOf(batch).find((row) => String(row._id) === trackingId);
  if (!entry) throw ApiError.notFound('رقم التراك ده مبقاش موجود — حدّث الصفحة');
  return entry;
}

/** One tracking number corrected (its number or note) — who corrected it is kept on it. */
export async function updateTracking(admin, batchId, trackingId, { number, note }) {
  const batch = await findBatch(batchId);
  const entry = findTracking(batch, trackingId);
  if (batch.stage === BATCH_STAGE.ARRIVED) throw ApiError.conflict(ARRIVED_ALREADY);
  assertNewTrackings(batch, [number], () => 'number', trackingId);
  if (entry.number === number && (entry.note ?? '') === (note ?? '')) return;

  const result = await Batch.updateOne(
    {
      _id: batch._id,
      stage: { $ne: BATCH_STAGE.ARRIVED },
      $and: [{ trackings: { $elemMatch: { _id: entry._id } } }, { trackings: { $not: { $elemMatch: { number, _id: { $ne: entry._id } } } } }],
    },
    {
      $set: {
        'trackings.$[entry].number': number,
        'trackings.$[entry].editedBy': admin._id,
        'trackings.$[entry].editedAt': new Date(),
        ...(note && { 'trackings.$[entry].note': note }),
        updatedBy: admin._id,
      },
      ...(!note && { $unset: { 'trackings.$[entry].note': 1 } }),
    },
    { arrayFilters: [{ 'entry._id': entry._id }] },
  );
  if (!result.matchedCount) throw ApiError.conflict(STALE_FORM, undefined, 'BATCH_CHANGED');

  await logActivity(admin, ACTIVITY.BATCH_TRACKING, {
    batch,
    details: { gsh: batch.number, tracking: number, edited: true, ...(entry.number !== number && { was: entry.number }) },
  });
}

/**
 * A tracking number written by mistake, off the GSH. A bag in Saudi Arabia keeps one at least; one still on its way
 * that loses its last one waits for a tracking number again.
 */
export async function removeTracking(admin, batchId, trackingId) {
  const batch = await findBatch(batchId);
  const entry = findTracking(batch, trackingId);
  if (batch.stage === BATCH_STAGE.ARRIVED) throw ApiError.conflict(ARRIVED_ALREADY);
  if (batch.stage === BATCH_STAGE.IN_SAUDI && trackingsOf(batch).length < 2) {
    throw ApiError.conflict('الباج وصلت السعودية — لازم يفضل ليها رقم تراك واحد على الأقل', undefined, 'LAST_TRACKING');
  }

  const result = await Batch.updateOne(
    {
      _id: batch._id,
      'trackings._id': entry._id,
      $or: [{ stage: { $in: [BATCH_STAGE.ORDERED, BATCH_STAGE.IN_TRANSIT] } }, { stage: BATCH_STAGE.IN_SAUDI, 'trackings.1': { $exists: true } }],
    },
    { $pull: { trackings: { _id: entry._id } }, $set: { updatedBy: admin._id } },
  );
  if (!result.matchedCount) throw ApiError.conflict(STALE_FORM, undefined, 'BATCH_CHANGED');
  await Batch.updateOne({ _id: batch._id, stage: BATCH_STAGE.IN_TRANSIT, 'trackings.0': { $exists: false } }, { $set: { stage: BATCH_STAGE.ORDERED } });

  await logActivity(admin, ACTIVITY.BATCH_TRACKING, { batch, details: { gsh: batch.number, tracking: entry.number, removed: true } });
}

/** The bag reached Saudi Arabia — only once it has a tracking number. */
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

/** A GSH made by mistake: its orders go back to «في انتظار الطلب من شي إن» — only while none of them moved on. */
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
