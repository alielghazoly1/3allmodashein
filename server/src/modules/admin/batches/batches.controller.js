import { z } from 'zod';
import mongoose from 'mongoose';
import { BATCH_STAGE, BATCH_STAGE_LIST, escapeRegex, normalizeGiftCard, normalizeOrderCode, toLatinDigits } from '@3allmoda/shared';
import { Batch } from '../../../models/Batch.js';
import { Order } from '../../../models/Order.js';
import { cursorPage, cursorQuery, cursorResponse, idParams, searchQuery } from '../../../core/http.js';
import { countByStatus } from '../../../services/counts.js';
import { recentActivity, toActivityFor } from '../../../services/activity.js';
import { SECRET, lookup } from '../../../core/secrets.js';
import { canSeeBatchMoney, toBatch } from '../../../serializers/batch.serializer.js';
import * as batches from './batches.service.js';

const POPULATE = [
  { path: 'createdBy', select: 'name' },
  { path: 'updatedBy', select: 'name' },
  { path: 'trackings.by', select: 'name' },
  { path: 'trackings.editedBy', select: 'name' },
  { path: 'saudiBy', select: 'name' },
  { path: 'arrivedBy', select: 'name' },
];

/** stage: one stage, or «open» — the ones whose bag hasn't arrived (where more orders can still go). */
export const batchesQuery = cursorQuery.extend({
  stage: z
    .enum([...BATCH_STAGE_LIST, 'open'])
    .optional()
    .catch(undefined),
  q: searchQuery,
});

export const orderParams = idParams.extend({ orderId: z.string().regex(/^[a-f\d]{24}$/i, 'معرّف غير صالح') });
export const trackingParams = idParams.extend({ trackingId: z.string().regex(/^[a-f\d]{24}$/i, 'معرّف غير صالح') });

const stageFilter = (stage) => {
  if (!stage) return {};
  if (stage === 'open') return { stage: { $in: [BATCH_STAGE.ORDERED, BATCH_STAGE.IN_TRANSIT, BATCH_STAGE.IN_SAUDI] } };
  return { stage };
};

/**
 * Search by a GSH number, a tracking number (any part of them) or an order's code (→ the GSH it is in) — and, for the
 * people who see GSH money, by the whole number of the gift card it was paid with (its fingerprint: no card is read).
 * User input is always escaped before being used in a RegExp.
 */
async function searchFilter(q, admin) {
  if (!q) return {};
  const code = normalizeOrderCode(q);
  if (code) {
    const order = await Order.findOne({ code }).select('batch').lean();
    return { _id: order?.batch ?? new mongoose.Types.ObjectId() }; // an order outside any GSH finds nothing
  }
  const text = toLatinDigits(q).trim();
  const card = canSeeBatchMoney(admin) ? normalizeGiftCard(text) : null;
  return {
    $or: [
      { numbers: { $regex: escapeRegex(text.toUpperCase().replace(/\s+/g, '')) } },
      { 'trackings.number': { $regex: escapeRegex(text), $options: 'i' } },
      { 'tracking.number': { $regex: escapeRegex(text), $options: 'i' } },
      ...(card ? [{ 'purchases.cardLookup': lookup(card, SECRET.giftCardLookup) }] : []),
    ],
  };
}

/**
 * Orders and pieces of each GSH, counted from its orders (one query for a page): the pieces are their products, from
 * the pricing — always what the orders say, even after one is priced again.
 */
export async function batchTotals(batchIds) {
  if (!batchIds.length) return new Map();
  const rows = await Order.aggregate([
    { $match: { batch: { $in: batchIds } } },
    { $group: { _id: '$batch', orders: { $sum: 1 }, pieces: { $sum: { $ifNull: ['$payment.itemsCount', 0] } } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), { orders: row.orders, pieces: row.pieces }]));
}

const EMPTY = { orders: 0, pieces: 0 };

/** Newest first, `limit` at a time (infinite scroll — see cursorPage). */
export async function listBatches(req, res) {
  const { cursor, limit, stage, q } = req.validated.query;
  const filter = { ...stageFilter(stage), ...(await searchFilter(q, req.admin)) };
  const page = await cursorPage(Batch, { filter, sortField: 'createdAt', cursor, limit, populate: POPULATE });
  const totals = await batchTotals(page.rows.map((batch) => batch._id));
  res.json(cursorResponse(page.rows.map((batch) => toBatch(batch, req.admin, totals.get(String(batch._id)) ?? EMPTY)), page));
}

/** How many GSH in each stage (tabs, the tracking badge). */
export async function batchesSummary(_req, res) {
  res.json(await countByStatus(Batch, BATCH_STAGE_LIST, 'stage'));
}

async function sendBatch(res, id, admin, extra = {}) {
  const [batch, activity] = await Promise.all([Batch.findById(id).populate(POPULATE).lean(), recentActivity({ batch: id })]);
  if (!batch) {
    res.json({ batch: null, ...extra });
    return;
  }
  const totals = await batchTotals([batch._id]);
  res.json({
    batch: toBatch(batch, admin, totals.get(String(batch._id)) ?? EMPTY),
    activity: activity.map((entry) => toActivityFor(entry, admin)),
    ...extra,
  });
}

export async function getBatch(req, res) {
  await batches.findBatch(req.validated.params.id);
  await sendBatch(res, req.validated.params.id, req.admin);
}

export async function createBatch(req, res) {
  const { batch, moved, skipped } = await batches.createBatch(req.admin, req.validated.body);
  res.status(201);
  await sendBatch(res, batch._id, req.admin, { moved: moved.length, skipped: skipped.length });
}

export async function updateBatch(req, res) {
  await batches.updateBatch(req.admin, req.validated.params.id, req.validated.body);
  await sendBatch(res, req.validated.params.id, req.admin);
}

export async function addOrders(req, res) {
  const { moved, skipped } = await batches.addOrders(req.admin, req.validated.params.id, req.validated.body.orderIds);
  await sendBatch(res, req.validated.params.id, req.admin, { moved: moved.length, skipped: skipped.length });
}

export async function removeOrder(req, res) {
  await batches.removeOrder(req.admin, req.validated.params.id, req.validated.params.orderId);
  await sendBatch(res, req.validated.params.id, req.admin);
}

/** The gift cards of a GSH, readable (logged) — never kept by a browser or a proxy. */
export async function revealCards(req, res) {
  const cards = await batches.revealCards(req.admin, req.validated.params.id);
  res.set('Cache-Control', 'no-store');
  res.json({ cards });
}

export async function addTrackings(req, res) {
  await batches.addTrackings(req.admin, req.validated.params.id, req.validated.body);
  await sendBatch(res, req.validated.params.id, req.admin);
}

export async function updateTracking(req, res) {
  const { id, trackingId } = req.validated.params;
  await batches.updateTracking(req.admin, id, trackingId, req.validated.body);
  await sendBatch(res, id, req.admin);
}

export async function removeTracking(req, res) {
  const { id, trackingId } = req.validated.params;
  await batches.removeTracking(req.admin, id, trackingId);
  await sendBatch(res, id, req.admin);
}

export async function markInSaudi(req, res) {
  await batches.markInSaudi(req.admin, req.validated.params.id);
  await sendBatch(res, req.validated.params.id, req.admin);
}

export async function markArrived(req, res) {
  const { moved } = await batches.markArrived(req.admin, req.validated.params.id, req.validated.body);
  await sendBatch(res, req.validated.params.id, req.admin, { moved });
}

export async function deleteBatch(req, res) {
  await batches.deleteBatch(req.admin, req.validated.params.id);
  res.status(204).end();
}
