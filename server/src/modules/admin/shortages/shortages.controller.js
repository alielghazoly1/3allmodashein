import { z } from 'zod';
import { SHORTAGE_STATES, escapeRegex, normalizeOrderCode } from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { cursorPage, cursorQuery, cursorResponse, searchQuery } from '../../../core/http.js';
import { toShortageOrder } from '../../../serializers/order.serializer.js';

/**
 * «النواقص» — its own page, for anyone working in the company: the orders with something missing (each with its
 * shortages, who wrote them and how they were settled). Changing a shortage goes through the order's own routes
 * (adminOrders.routes.js). Both tabs read through their own index (models/Order.js), however many orders there are.
 */

const POPULATE = [
  { path: 'customer', select: 'name phone' },
  { path: 'batch', select: 'number stage' },
  { path: 'shortages.by', select: 'name' },
  { path: 'shortages.resolvedBy', select: 'name' },
];

const SELECT = 'code status customer batch payment.itemsCount shortages openShortages resolvedShortages createdAt updatedAt';

/** state: «open» — a shortage still open · «resolved» — all settled. q: an order's code, or words of a shortage. */
export const shortagesQuery = cursorQuery.extend({
  state: z.enum(SHORTAGE_STATES).catch('open'),
  q: searchQuery,
});

const STATE_FILTER = {
  open: { openShortages: { $gt: 0 } },
  resolved: { resolvedShortages: { $gt: 0 }, openShortages: 0 },
};

function searchFilter(q) {
  if (!q) return {};
  const code = normalizeOrderCode(q);
  if (code) return { code };
  return { 'shortages.what': { $regex: escapeRegex(q), $options: 'i' } };
}

/** Newest orders first, `limit` at a time (infinite scroll — see cursorPage). */
export async function listShortages(req, res) {
  const { cursor, limit, state, q } = req.validated.query;
  const filter = { ...STATE_FILTER[state], ...searchFilter(q) };
  const page = await cursorPage(Order, { filter, sortField: 'createdAt', cursor, limit, select: SELECT, populate: POPULATE });
  res.json(cursorResponse(page.rows.map(toShortageOrder), page));
}

/** How many orders in each tab (the menu's badge: the open ones). */
export async function shortagesSummary(_req, res) {
  const [open, resolved] = await Promise.all([Order.countDocuments(STATE_FILTER.open), Order.countDocuments(STATE_FILTER.resolved)]);
  res.json({ open, resolved });
}
