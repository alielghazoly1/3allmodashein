import { z } from 'zod';
import mongoose from 'mongoose';
import { BATCH_STAGE, BATCH_STAGE_LIST, escapeRegex, normalizeOrderCode, toLatinDigits } from '@3allmoda/shared';
import { Batch } from '../../../models/Batch.js';
import { Order } from '../../../models/Order.js';
import { cursorPage, cursorQuery, cursorResponse, idParams, searchQuery } from '../../../core/http.js';
import { countByStatus } from '../../../services/counts.js';
import { recentActivity, toActivityFor } from '../../../services/activity.js';
import { toBatch } from '../../../serializers/batch.serializer.js';
import * as batches from './batches.service.js';

const POPULATE = [
  { path: 'createdBy', select: 'name' },
  { path: 'updatedBy', select: 'name' },
  { path: 'tracking.by', select: 'name' },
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

const stageFilter = (stage) => {
  if (!stage) return {};
  if (stage === 'open') return { stage: { $in: [BATCH_STAGE.ORDERED, BATCH_STAGE.IN_TRANSIT, BATCH_STAGE.IN_SAUDI] } };
  return { stage };
};

/**
 * Search by the GSH number, the tracking number (any part of them) or an order's code (→ the GSH it is in).
 * User input is always escaped before being used in a RegExp.
 */
async function searchFilter(q) {
  if (!q) return {};
  const code = normalizeOrderCode(q);
  if (code) {
    const order = await Order.findOne({ code }).select('batch').lean();
    return { _id: order?.batch ?? new mongoose.Types.ObjectId() }; // an order outside any GSH finds nothing
  }
  const text = toLatinDigits(q).trim();
  return {
    $or: [
      { numbers: { $regex: escapeRegex(text.toUpperCase().replace(/\s+/g, '')) } },
      { 'tracking.number': { $regex: escapeRegex(text), $options: 'i' } },
    ],
  };
}

/** Newest first, `limit` at a time (infinite scroll — see cursorPage). */
export async function listBatches(req, res) {
  const { cursor, limit, stage, q } = req.validated.query;
  const filter = { ...stageFilter(stage), ...(await searchFilter(q)) };
  const page = await cursorPage(Batch, { filter, sortField: 'createdAt', cursor, limit, populate: POPULATE });
  res.json(cursorResponse(page.rows.map((batch) => toBatch(batch, req.admin)), page));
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
  res.json({ batch: toBatch(batch, admin), activity: activity.map((entry) => toActivityFor(entry, admin)), ...extra });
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

export async function setTracking(req, res) {
  await batches.setTracking(req.admin, req.validated.params.id, req.validated.body);
  await sendBatch(res, req.validated.params.id, req.admin);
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
