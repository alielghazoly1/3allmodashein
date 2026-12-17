import mongoose from 'mongoose';
import { z } from 'zod';
import {
  ACTIVITY,
  BATCH_STAGE,
  EG_GOVERNORATES,
  ORDER_STATUS,
  ORDER_STATUS_LIST,
  STATUS_ACTIVITY,
  canPriceOrder,
  isReadyToBuy,
  objectIdSchema,
  orderBalance,
  previousStatus,
} from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { Activity } from '../../../models/Activity.js';
import { ApiError } from '../../../core/ApiError.js';
import { cursorPage, cursorQuery, cursorResponse, searchQuery } from '../../../core/http.js';
import { deleteImages, uploadImage, uploadImages } from '../../../services/storage.js';
import { orderSearchFilter } from '../../../services/search.js';
import { countByStatus } from '../../../services/counts.js';
import { logActivities, logActivity, recentActivity, toActivityFor } from '../../../services/activity.js';
import { toAdminOrder, toAdminOrderRow } from '../../../serializers/order.serializer.js';
import { getSettings, setDepositPlans as saveDepositPlans } from '../../../services/settings.js';
import { assertTransition, settlePriced, transitionMany, transitionOrder } from '../../orders/order.service.js';
import { attachmentId } from '../../orders/requestVersion.js';
import { photosOf } from '../sorting/sorting.service.js';
import { editOrderRequest, revertOrderEdit } from './requestEdits.service.js';
import { addShortage, removeShortage, resolveShortage } from './shortages.service.js';

const S = ORDER_STATUS;

export const ordersQuery = cursorQuery.extend({
  status: z.enum(ORDER_STATUS_LIST).optional().catch(undefined),
  q: searchQuery,
  /** Orders a team member worked on (any step: payment, sorting, shipping…)… */
  handledBy: objectIdSchema.optional().catch(undefined),
  /** …since this moment (e.g. "today" on the member's page). */
  handledSince: z.coerce.date().optional().catch(undefined),
  /** The orders of one GSH. */
  batch: objectIdSchema.optional().catch(undefined),
  /** The orders shipped to one governorate (the shipping desk). */
  governorate: z.enum(EG_GOVERNORATES).optional().catch(undefined),
});

/**
 * Orders a team member worked on.
 * - with `since` (their page: today / 7 / 30 days): any action in the activity log — status steps, but also splitting
 *   a link or correcting amounts — exactly what the "طلبات اشتغل عليها" number counts (the { actor, at } index)
 * - without: every order with a status step they did (all time, through the timeline.by index)
 */
async function handledByFilter(memberId, since) {
  if (!memberId) return {};
  const actor = new mongoose.Types.ObjectId(String(memberId));
  if (!since) return { 'timeline.by': actor };
  const ids = await Activity.distinct('order', { actor, at: { $gte: since }, order: { $ne: null } });
  return { _id: { $in: ids } };
}

/** Fields of an order row (lists, search, customer page) — incl. every step and who did it (a timeline has ~8 entries). */
export const ROW_FIELDS = {
  code: 1,
  status: 1,
  customer: 1,
  address: 1,
  batch: 1,
  links: 1,
  'request.attachments.kind': 1,
  'photos.publicId': 1,
  'payment.receivedAmount': 1,
  'shipment.waybill': 1,
  'shipment.reference': 1,
  'shipment.note': 1,
  openShortages: 1,
  'payment.orderPriceSar': 1,
  'payment.sarRate': 1,
  'payment.itemsCount': 1,
  'payment.verifiedAt': 1,
  createdAt: 1,
  updatedAt: 1,
  timeline: 1,
};
export const ROW_POPULATE = [
  { path: 'customer', select: 'name phone' },
  { path: 'timeline.by', select: 'name' },
  { path: 'batch', select: 'number stage' },
  { path: 'shipment.waybill.uploadedBy', select: 'name' },
];

const DETAIL_POPULATE = [
  { path: 'customer', select: 'name phone' },
  { path: 'timeline.by', select: 'name' },
  { path: 'payment.verifiedBy', select: 'name' },
  { path: 'photos.uploadedBy', select: 'name' },
  { path: 'batch', select: 'number stage shippingMethod trackings.number tracking.number' },
  { path: 'shipment.waybill.uploadedBy', select: 'name' },
  { path: 'shipment.updatedBy', select: 'name' },
  { path: 'payment.pricedBy', select: 'name' },
  { path: 'found.by', select: 'name' },
  { path: 'edits.by', select: 'name' },
  { path: 'edits.revertedBy', select: 'name' },
  { path: 'shortages.by', select: 'name' },
  { path: 'shortages.resolvedBy', select: 'name' },
];

async function findOrder(id) {
  const order = await Order.findById(id).select('status receipt customer payment.receivedAmount payment.orderPriceSar payment.sarRate payment.itemsCount').lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  return order;
}

async function sendOrder(res, id, admin) {
  const [order, activity] = await Promise.all([Order.findById(id).populate(DETAIL_POPULATE).lean(), recentActivity({ order: id })]);
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  res.json({ order: toAdminOrder(order, admin), activity: activity.map((entry) => toActivityFor(entry, admin)) });
}

const logStep = (admin, order, status, details) =>
  logActivity(admin, STATUS_ACTIVITY[status], { order, customer: order.customer, details });

/** Newest first, `limit` at a time (infinite scroll — see cursorPage). */
export async function listOrders(req, res) {
  const { cursor, limit, status, q, handledBy, handledSince, batch, governorate } = req.validated.query;
  const filter = {
    ...(status && { status }),
    ...(governorate && { 'address.governorate': governorate }),
    ...(batch && { batch: new mongoose.Types.ObjectId(String(batch)) }),
    ...(await handledByFilter(handledBy, handledSince)),
    ...(q && (await orderSearchFilter(q))),
  };

  const page = await cursorPage(Order, { filter, sortField: 'createdAt', cursor, limit, select: ROW_FIELDS, populate: ROW_POPULATE });
  res.json(cursorResponse(page.rows.map((order) => toAdminOrderRow(order, req.admin)), page));
}

/** Number of orders in every status (tabs badges + work queues) — the shortages have their own page and counts. */
export async function ordersSummary(_req, res) {
  res.json(await countByStatus(Order, ORDER_STATUS_LIST));
}

export async function getOrder(req, res) {
  await sendOrder(res, req.validated.params.id, req.admin);
}

/**
 * The money arrived. An order «مسؤول التسعير» priced while its payment was being checked goes on to «في انتظار الطلب
 * من شي إن» at once (its pricing step written for the pricer) — checked on the saved order, so a pricing saved a moment
 * before the confirmation is never missed.
 */
export async function verifyPayment(req, res) {
  const { receivedAmount } = req.validated.body;
  const order = await findOrder(req.validated.params.id);

  const verified = await transitionOrder(order, S.PAYMENT_VERIFIED, {
    admin: req.admin,
    set: { 'payment.receivedAmount': receivedAmount, 'payment.verifiedAt': new Date(), 'payment.verifiedBy': req.admin._id },
  });
  await logStep(req.admin, order, S.PAYMENT_VERIFIED, { receivedAmount });
  if (isReadyToBuy(verified)) await settlePriced(order._id, verified.payment.pricedBy ?? req.admin._id);
  await sendOrder(res, order._id, req.admin);
}

export async function rejectPayment(req, res) {
  const { reason } = req.validated.body;
  const order = await findOrder(req.validated.params.id);

  await transitionOrder(order, S.REJECTED, {
    admin: req.admin,
    note: reason,
    set: { 'payment.rejectionReason': reason },
  });
  await logStep(req.admin, order, S.REJECTED, { reason });
  await sendOrder(res, order._id, req.admin);
}

/** Correct the amounts after verification (e.g. the price in riyals becomes known later). */
export async function updatePayment(req, res) {
  const order = await findOrder(req.validated.params.id);
  if (order.status === S.PENDING || order.status === S.REJECTED) {
    throw ApiError.conflict('لازم يتم تأكيد الدفع الأول قبل تعديل المبالغ');
  }

  const { receivedAmount } = req.validated.body;
  const before = order.payment?.receivedAmount ?? null;
  if (receivedAmount !== before) {
    await Order.updateOne({ _id: order._id }, { $set: { 'payment.receivedAmount': receivedAmount } }, { runValidators: true });
    await logActivity(req.admin, ACTIVITY.PAYMENT_UPDATED, { order, customer: order.customer, details: { receivedAmount: { from: before, to: receivedAmount } } });
  }
  await sendOrder(res, order._id, req.admin);
}

/**
 * Saves an order's pricing as it was just read. From «في انتظار التسعير» it is the step to «في انتظار الطلب من شي إن»
 * (one atomic write: the numbers, the status, the timeline); otherwise it only corrects the numbers, and only while the
 * order is still in the status it was read in. Only what changed is saved and logged (from → to).
 */
async function savePricing(order, body, admin) {
  if (order.status === S.DELIVERED) throw ApiError.conflict('الطلب اتوصل للعميل — مينفعش تغيّر سعره');
  if (!canPriceOrder(order.status)) throw ApiError.conflict('الدفع بتاع الطلب ده اترفض — مينفعش يتسعّر دلوقتي');

  const changes = {};
  for (const key of ['orderPriceSar', 'sarRate', 'itemsCount']) {
    const before = order.payment?.[key] ?? null;
    if (body[key] !== before) changes[key] = { from: before, to: body[key] };
  }
  const changed = Object.keys(changes).length > 0;
  const set = Object.fromEntries(Object.entries(changes).map(([key, { to }]) => [`payment.${key}`, to]));
  if (changed) Object.assign(set, { 'payment.pricedAt': new Date(), 'payment.pricedBy': admin._id });

  if (order.status === S.PAYMENT_VERIFIED) {
    await transitionOrder(order, S.PRICED, { admin, set });
  } else if (changed) {
    const saved = await Order.updateOne({ _id: order._id, status: order.status }, { $set: set }, { runValidators: true });
    if (!saved.matchedCount) throw ApiError.conflict('حالة الطلب اتغيرت من شوية — حدّث الصفحة وجرب تاني', undefined, 'ORDER_CHANGED');
  } else {
    return;
  }
  await logActivity(admin, ACTIVITY.ORDER_PRICED, { order, customer: order.customer, details: changes });
}

/**
 * PUT /admin/orders/:id/pricing — «مسؤول التسعير» prices the order: its price on SHEIN in riyals, this order's riyal
 * rate (with the amount received they give what is left to pay on delivery) and how many products it has. Saved while
 * it waits for its pricing, the order moves on to «في انتظار الطلب من شي إن». An order whose status changed between
 * reading it and saving (its payment confirmed at that very moment) is read again and saved again — at most twice.
 */
export async function setPricing(req, res) {
  const { id } = req.validated.params;
  for (let attempt = 1; ; attempt += 1) {
    try {
      await savePricing(await findOrder(id), req.validated.body, req.admin);
      break;
    } catch (err) {
      if (err?.code !== 'ORDER_CHANGED' || attempt === 3) throw err;
    }
  }
  await sendOrder(res, id, req.admin);
}

/** «خطط الديبوزيت» as the pricing form shows them: the plans, who changed them last and when. */
const toDepositPlans = (settings) => ({
  plans: settings.depositPlans,
  updatedBy: settings.depositPlansUpdatedBy,
  updatedAt: settings.depositPlansUpdatedAt,
});

/**
 * The riyal rates to offer when an order is priced: «خطط الديبوزيت» (50% → 14, 75% → 13…), the owner's rate
 * («تسعير شي إن») and the last ones used (each once, newest first) — «مسؤول التسعير» still writes the one of this order.
 */
export async function sarRates(_req, res) {
  const [settings, recent] = await Promise.all([
    getSettings(),
    Order.find({ 'payment.sarRate': { $exists: true } })
      .sort({ 'payment.pricedAt': -1, 'payment.verifiedAt': -1 })
      .limit(40)
      .select('payment.sarRate')
      .lean(),
  ]);
  const rates = [...new Set(recent.map((order) => order.payment.sarRate))].slice(0, 4);
  res.json({ current: settings.sarRate ?? null, recent: rates, depositPlans: toDepositPlans(settings) });
}

/**
 * PUT /admin/orders/deposit-plans { plans } — «مسؤول التسعير» (and the owner) write the whole list. Logged with what
 * changed; an order keeps the rate it was priced with.
 */
export async function setDepositPlans(req, res) {
  const before = await getSettings();
  const { plans } = req.validated.body;
  const same = JSON.stringify(before.depositPlans) === JSON.stringify(plans);
  const settings = same ? before : await saveDepositPlans(plans, req.admin._id);
  if (!same) {
    await logActivity(req.admin, ACTIVITY.SETTINGS_UPDATED, { details: { changed: ['depositPlans'], plans: plans.map((plan) => `${plan.percent}% → ${plan.rate}`) } });
  }
  res.json(toDepositPlans(settings));
}


/**
 * An order enters the warehouse with its bag: only once its GSH got its tracking number and reached Saudi Arabia
 * (the GSH page moves the whole bag; one order can come in alone only then).
 */
async function assertBagsReachedSaudi(orderIds) {
  const orders = await Order.find({ _id: { $in: orderIds }, batch: { $exists: true } })
    .select('code batch')
    .populate('batch', 'stage')
    .lean();
  const early = orders.filter((order) => order.batch && ![BATCH_STAGE.IN_SAUDI, BATCH_STAGE.ARRIVED].includes(order.batch.stage));
  if (!early.length) return;
  throw ApiError.conflict(
    `الباج بتاعة ${early.length === 1 ? 'الطلب' : 'الطلبات'} ده لسه موصلتش السعودية: ${early.map((order) => order.code).join('، ')} — التراك ووصول السعودية من صفحة الـ GSH الأول`,
    undefined,
    'SAUDI_FIRST',
  );
}

/** Arrived at the warehouse / handed to shipping / delivered. */
export async function updateStatus(req, res) {
  const { status, note } = req.validated.body;
  const order = await findOrder(req.validated.params.id);
  if (status === S.IN_WAREHOUSE) await assertBagsReachedSaudi([order._id]);

  await transitionOrder(order, status, { admin: req.admin, note });
  await logStep(req.admin, order, status, note ? { note } : undefined);
  await sendOrder(res, order._id, req.admin);
}

/** Sorting done — optionally with photos of the products for the customer. */
export async function sortOrder(req, res) {
  const { note } = req.validated.body;
  const order = await findOrder(req.validated.params.id);
  assertTransition(order.status, S.SORTED, req.admin); // check before uploading anything

  const files = req.files ?? [];
  const uploaded = files.length ? await uploadImages(files.map((file) => file.buffer), { folder: 'sorting' }) : [];

  try {
    const uploadedAt = new Date();
    const photos = uploaded.map((image) => ({ ...image, uploadedBy: req.admin._id, uploadedAt }));
    await transitionOrder(order, S.SORTED, {
      admin: req.admin,
      note,
      push: photos.length ? { photos: { $each: photos } } : {},
    });
  } catch (err) {
    await deleteImages(uploaded.map((image) => image.publicId));
    throw err;
  }

  const { found = [], request } = await Order.findById(order._id).select('found.photo request.attachments').lean();
  const pieces = photosOf({ request }).map(attachmentId);
  const ticked = found.filter((entry) => pieces.includes(entry.photo)).length;
  await logStep(req.admin, order, S.SORTED, { photos: uploaded.length, ...(pieces.length && { found: ticked, outOf: pieces.length }), ...(note && { note }) });
  await sendOrder(res, order._id, req.admin);
}

/* ───────────── shipping ───────────── */

export const shippingSummaryQuery = z.object({ status: z.enum([S.SORTED, S.SHIPPING]).catch(S.SORTED) });

/**
 * GET /admin/orders/shipping-summary?status= — the shipping desk at a glance: how many orders wait there, what is
 * collected for them at the door (pounds), how many were never priced, and the orders of each governorate.
 */
export async function shippingSummary(req, res) {
  const { status } = req.validated.query;
  const places = new Map();
  let orders = 0;
  let cents = 0;
  let unpriced = 0;
  const rows = Order.find({ status }).select('address.governorate payment.receivedAmount payment.orderPriceSar payment.sarRate').lean().cursor();
  for await (const order of rows) {
    orders += 1;
    const balance = orderBalance(order.payment);
    if (balance) cents += Math.round(balance.remaining * 100);
    else unpriced += 1;
    const place = order.address?.governorate;
    if (place) places.set(place, (places.get(place) ?? 0) + 1);
  }
  res.json({
    orders,
    remaining: cents / 100,
    unpriced,
    governorates: [...places].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ar')),
  });
}

/** Orders whose waybill can be added or changed: ready for the courier, with it, or delivered. */
const WAYBILL_STATUSES = [S.SORTED, S.SHIPPING, S.DELIVERED];

/**
 * The waybill (بوليصة الشحن) of one order — a photo the customer sees once it ships. A new one replaces the old.
 * Saved only if nobody changed it meanwhile (two people on the same order never lose a photo in storage).
 */
export async function setWaybill(req, res) {
  const { id } = req.validated.params;
  const order = await Order.findById(id).select('status customer shipment.waybill').lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  if (!WAYBILL_STATUSES.includes(order.status)) throw ApiError.conflict('البوليصة بتتضاف بعد ما الطلب يتفرز ويبقى جاهز للشحن');

  const previous = order.shipment?.waybill ?? null;
  const image = await uploadImage(req.file.buffer, { folder: 'waybills' });
  try {
    const saved = await Order.updateOne(
      { _id: order._id, status: { $in: WAYBILL_STATUSES }, 'shipment.waybill.publicId': previous?.publicId ?? { $exists: false } },
      { $set: { 'shipment.waybill': { ...image, uploadedBy: req.admin._id, uploadedAt: new Date() } } },
      { runValidators: true },
    );
    if (!saved.matchedCount) throw ApiError.conflict('البوليصة اتغيرت من شوية — حدّث الصفحة وشوفها', undefined, 'WAYBILL_CHANGED');
  } catch (err) {
    await deleteImages([image.publicId]);
    throw err;
  }

  if (previous?.publicId) await deleteImages([previous.publicId]);
  await logActivity(req.admin, ACTIVITY.WAYBILL_ADDED, { order, customer: order.customer, ...(previous && { details: { replaced: true } }) });
  await sendOrder(res, order._id, req.admin);
}

export async function removeWaybill(req, res) {
  const { id } = req.validated.params;
  const order = await Order.findOneAndUpdate(
    { _id: id, 'shipment.waybill.publicId': { $exists: true } },
    { $unset: { 'shipment.waybill': 1 } },
    { projection: { customer: 1, 'shipment.waybill': 1 } },
  ).lean();
  if (!order) throw ApiError.notFound('مفيش بوليصة على الطلب ده');

  await deleteImages([order.shipment.waybill.publicId]);
  await logActivity(req.admin, ACTIVITY.WAYBILL_REMOVED, { order, customer: order.customer });
  await sendOrder(res, order._id, req.admin);
}

/** The shipping team's own reference of a shipment — the courier's number, a note (team only; empty clears it). */
export async function updateShipment(req, res) {
  const { reference, note } = req.validated.body;
  const order = await Order.findById(req.validated.params.id).select('status customer shipment.reference').lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  if (!WAYBILL_STATUSES.includes(order.status)) throw ApiError.conflict('رقم الشحنة بيتكتب بعد ما الطلب يتفرز ويبقى جاهز للشحن');

  const set = { 'shipment.updatedBy': req.admin._id, 'shipment.updatedAt': new Date() };
  const unset = {};
  if (reference) set['shipment.reference'] = reference;
  else unset['shipment.reference'] = 1;
  if (note) set['shipment.note'] = note;
  else unset['shipment.note'] = 1;
  await Order.updateOne({ _id: order._id }, { $set: set, ...(Object.keys(unset).length && { $unset: unset }) }, { runValidators: true });

  await logActivity(req.admin, ACTIVITY.SHIPMENT_UPDATED, { order, customer: order.customer, ...(reference && { details: { reference } }) });
  await sendOrder(res, order._id, req.admin);
}

/**
 * The same step for many orders at once — the courier picked up today's orders, they were delivered, a bag arrived.
 * Orders someone else moved meanwhile are reported (never moved twice). → { moved, skipped: [{ id, code, status }] }
 */
export async function bulkUpdateStatus(req, res) {
  const { ids, status, note } = req.validated.body;
  assertTransition(previousStatus(status), status, req.admin);
  if (status === S.IN_WAREHOUSE) await assertBagsReachedSaudi(ids);

  const { moved, skipped } = await transitionMany(ids, status, { admin: req.admin, note });
  const [movedOrders, skippedOrders] = await Promise.all([
    moved.length ? Order.find({ _id: { $in: moved } }).select('customer').lean() : [],
    skipped.length ? Order.find({ _id: { $in: skipped } }).select('code status').lean() : [],
  ]);
  await logActivities(
    req.admin,
    STATUS_ACTIVITY[status],
    movedOrders.map((order) => ({ order: order._id, customer: order.customer, ...(note && { details: { note } }) })),
  );

  res.json({
    moved: moved.length,
    skipped: skippedOrders.map((order) => ({ id: String(order._id), code: order.code, status: order.status })),
  });
}

/* ───────────── what the customer asked for, changed by the team ───────────── */

export const editParams = z.object({ id: objectIdSchema, editId: objectIdSchema });

/** PUT /admin/orders/:id/request — multipart: { details, keep: [photo ids], reason, rev } + new photos (`images`) */
export async function editRequest(req, res) {
  const { id } = req.validated.params;
  await editOrderRequest({ orderId: id, admin: req.admin, files: req.files ?? [], ...req.validated.body });
  await sendOrder(res, id, req.admin);
}

/** POST /admin/orders/:id/request/edits/:editId/revert — the latest edit only. */
export async function revertEdit(req, res) {
  const { id, editId } = req.validated.params;
  await revertOrderEdit({ orderId: id, editId, admin: req.admin });
  await sendOrder(res, id, req.admin);
}

/* ───────────── «النواقص» (team only) ───────────── */

export const shortageParams = z.object({ id: objectIdSchema, shortageId: objectIdSchema });

/** POST /admin/orders/:id/shortages { what, qty } */
export async function createShortage(req, res) {
  await addShortage({ orderId: req.validated.params.id, admin: req.admin, ...req.validated.body });
  await sendOrder(res, req.validated.params.id, req.admin);
}

/** PATCH /admin/orders/:id/shortages/:shortageId { resolved, resolution? } */
export async function updateShortage(req, res) {
  const { id, shortageId } = req.validated.params;
  await resolveShortage({ orderId: id, shortageId, admin: req.admin, ...req.validated.body });
  await sendOrder(res, id, req.admin);
}

/** DELETE /admin/orders/:id/shortages/:shortageId — written by mistake. */
export async function deleteShortage(req, res) {
  const { id, shortageId } = req.validated.params;
  await removeShortage({ orderId: id, shortageId, admin: req.admin });
  await sendOrder(res, id, req.admin);
}
