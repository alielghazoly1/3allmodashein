import mongoose from 'mongoose';
import { z } from 'zod';
import { ACTIVITY, ORDER_LIMITS, ORDER_STATUS, ORDER_STATUS_LIST, STATUS_ACTIVITY, objectIdSchema } from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { Activity } from '../../../models/Activity.js';
import { ApiError } from '../../../core/ApiError.js';
import { cursorPage, cursorQuery, cursorResponse, idParams, searchQuery } from '../../../core/http.js';
import { deleteImages, uploadImages } from '../../../services/storage.js';
import { orderSearchFilter } from '../../../services/search.js';
import { countByStatus } from '../../../services/counts.js';
import { logActivity, recentActivity, toActivityFor } from '../../../services/activity.js';
import { toAdminOrder, toAdminOrderRow } from '../../../serializers/order.serializer.js';
import { assertTransition, transitionOrder } from '../../orders/order.service.js';

const S = ORDER_STATUS;

export const ordersQuery = cursorQuery.extend({
  status: z.enum(ORDER_STATUS_LIST).optional().catch(undefined),
  q: searchQuery,
  /** Orders a team member worked on (any step: payment, sorting, shipping…)… */
  handledBy: objectIdSchema.optional().catch(undefined),
  /** …since this moment (e.g. "today" on the member's page). */
  handledSince: z.coerce.date().optional().catch(undefined),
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
  links: 1,
  'request.attachments.kind': 1,
  'photos.publicId': 1,
  'payment.receivedAmount': 1,
  createdAt: 1,
  updatedAt: 1,
  timeline: 1,
};
export const ROW_POPULATE = [
  { path: 'customer', select: 'name phone' },
  { path: 'timeline.by', select: 'name' },
];

const DETAIL_POPULATE = [
  { path: 'customer', select: 'name phone' },
  { path: 'timeline.by', select: 'name' },
  { path: 'payment.verifiedBy', select: 'name' },
  { path: 'photos.uploadedBy', select: 'name' },
  { path: 'linkSplits.by', select: 'name' },
];

/** :id + :index — which of the customer's links (0-based). */
export const linkParams = idParams.extend({
  index: z.coerce.number({ error: 'رقم لينك غير صالح' }).int().min(0).max(ORDER_LIMITS.maxLinks - 1),
});

async function findOrder(id) {
  const order = await Order.findById(id).select('status receipt customer payment.receivedAmount payment.orderCost').lean();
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
  const { cursor, limit, status, q, handledBy, handledSince } = req.validated.query;
  const filter = {
    ...(status && { status }),
    ...(await handledByFilter(handledBy, handledSince)),
    ...(q && (await orderSearchFilter(q))),
  };

  const page = await cursorPage(Order, { filter, sortField: 'createdAt', cursor, limit, select: ROW_FIELDS, populate: ROW_POPULATE });
  res.json(cursorResponse(page.rows.map((order) => toAdminOrderRow(order, req.admin)), page));
}

/** Number of orders in every status (tabs badges + work queues). */
export async function ordersSummary(_req, res) {
  res.json(await countByStatus(Order, ORDER_STATUS_LIST));
}

export async function getOrder(req, res) {
  await sendOrder(res, req.validated.params.id, req.admin);
}

export async function verifyPayment(req, res) {
  const { receivedAmount, orderCost, note } = req.validated.body;
  const order = await findOrder(req.validated.params.id);

  await transitionOrder(order, S.PAYMENT_VERIFIED, {
    admin: req.admin,
    note,
    set: {
      'payment.receivedAmount': receivedAmount,
      ...(orderCost !== undefined && { 'payment.orderCost': orderCost }),
      'payment.verifiedAt': new Date(),
      'payment.verifiedBy': req.admin._id,
    },
  });
  await logStep(req.admin, order, S.PAYMENT_VERIFIED, { receivedAmount, orderCost, note });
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

/** Correct the amounts after verification (e.g. the order cost becomes known later). */
export async function updatePayment(req, res) {
  const { receivedAmount, orderCost } = req.validated.body;
  const order = await findOrder(req.validated.params.id);
  if (order.status === S.PENDING || order.status === S.REJECTED) {
    throw ApiError.conflict('لازم يتم تأكيد الدفع الأول قبل تعديل المبالغ');
  }

  const set = {};
  const changes = {};
  if (receivedAmount !== undefined) {
    set['payment.receivedAmount'] = receivedAmount;
    changes.receivedAmount = { from: order.payment?.receivedAmount ?? null, to: receivedAmount };
  }
  if (orderCost !== undefined) {
    set['payment.orderCost'] = orderCost;
    changes.orderCost = { from: order.payment?.orderCost ?? null, to: orderCost };
  }
  await Order.updateOne({ _id: order._id }, { $set: set }, { runValidators: true });

  await logActivity(req.admin, ACTIVITY.PAYMENT_UPDATED, { order, customer: order.customer, details: changes });
  await sendOrder(res, order._id, req.admin);
}

const pieces = (products) => products.reduce((sum, product) => sum + (product.qty ?? 1), 0);

async function findSourceLink(id, index) {
  const order = await Order.findById(id).select('links linkSplits.source customer').lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  const source = order.links[index];
  if (!source) throw ApiError.notFound('اللينك ده مش موجود في الطلب');
  return { order, source };
}

/**
 * Payment reviewer: a customer link (usually a shared bag) → the products inside it.
 * Saving again replaces the previous breakdown. The customer's own links never change.
 */
export async function splitLink(req, res) {
  const { id, index } = req.validated.params;
  const { products } = req.validated.body;
  const { order, source } = await findSourceLink(id, index);

  const split = { source, products, by: req.admin._id, at: new Date() };
  const options = { runValidators: true };
  let edited = false;
  // each update is atomic and never touches the breakdowns of the other links
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const replaced = await Order.updateOne({ _id: order._id, 'linkSplits.source': source }, { $set: { 'linkSplits.$': split } }, options);
    if (replaced.matchedCount) {
      edited = true;
      break;
    }
    const added = await Order.updateOne({ _id: order._id, 'linkSplits.source': { $ne: source } }, { $push: { linkSplits: split } }, options);
    if (added.matchedCount) break;
  }

  await logActivity(req.admin, ACTIVITY.LINK_SPLIT, {
    order,
    customer: order.customer,
    details: { link: index + 1, products: products.length, pieces: pieces(products), ...(edited && { edited: true }) },
  });
  await sendOrder(res, order._id, req.admin);
}

/** Back to the customer's original link (as it was submitted). */
export async function unsplitLink(req, res) {
  const { id, index } = req.validated.params;
  const { order, source } = await findSourceLink(id, index);

  // match only if this link is split (timestamps make every update count as "modified")
  const removed = await Order.updateOne({ _id: order._id, 'linkSplits.source': source }, { $pull: { linkSplits: { source } } });
  if (!removed.matchedCount) throw ApiError.notFound('اللينك ده مش متقسم');

  await logActivity(req.admin, ACTIVITY.LINK_UNSPLIT, { order, customer: order.customer, details: { link: index + 1 } });
  await sendOrder(res, order._id, req.admin);
}

/** Arrived at the warehouse / handed to shipping / delivered. */
export async function updateStatus(req, res) {
  const { status, note } = req.validated.body;
  const order = await findOrder(req.validated.params.id);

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

  await logStep(req.admin, order, S.SORTED, { photos: uploaded.length, ...(note && { note }) });
  await sendOrder(res, order._id, req.admin);
}
