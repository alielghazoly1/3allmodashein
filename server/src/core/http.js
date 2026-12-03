import { z } from 'zod';
import mongoose from 'mongoose';
import { PAGINATION } from '@3allmoda/shared';

/** :id route param — must be a MongoDB ObjectId. */
export const idParams = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'معرّف غير صالح'),
});

export const searchQuery = z.string().trim().max(60).optional().catch(undefined);

/* ───────────── cursor pagination (infinite scroll) ─────────────
 * `skip()` gets slower with every page and counting a big collection on each request is expensive.
 * Instead the client sends back the position of the last row it has ("<time>_<id>") and gets the next rows
 * after it — always fast through the index, even with hundreds of thousands of orders, and no duplicated
 * or missing rows when new ones arrive while scrolling.
 */

/** ?cursor&limit — an invalid cursor simply starts from the beginning. */
export const cursorQuery = z.object({
  cursor: z
    .string()
    .regex(/^\d{1,15}_[a-f\d]{24}$/i)
    .optional()
    .catch(undefined),
  limit: z.coerce.number().int().min(1).max(PAGINATION.maxLimit).catch(PAGINATION.defaultLimit),
});

function parseCursor(cursor) {
  if (!cursor) return null;
  const [time, id] = cursor.split('_');
  return { at: new Date(Number(time)), id: new mongoose.Types.ObjectId(id) };
}

const makeCursor = (row, field) => `${new Date(row[field]).getTime()}_${row._id}`;

/**
 * Rows of `Model` sorted by a date field (newest first by default), `limit` at a time.
 * Returns { rows, nextCursor, total } — `total` only on the first page (counting once, not on every scroll).
 *   await cursorPage(Order, { filter, sortField: 'createdAt', cursor, limit, select, populate })
 * The model needs an index on { ...filterFields, [sortField]: direction, _id: direction }.
 */
export async function cursorPage(Model, { filter = {}, sortField, direction = -1, cursor, limit, select, populate, withTotal = !cursor }) {
  const after = parseCursor(cursor);
  const op = direction === -1 ? '$lt' : '$gt';
  const pageFilter = after
    ? { $and: [filter, { $or: [{ [sortField]: { [op]: after.at } }, { [sortField]: after.at, _id: { [op]: after.id } }] }] }
    : filter;

  let query = Model.find(pageFilter)
    .sort({ [sortField]: direction, _id: direction })
    .limit(limit + 1);
  if (select) query = query.select(select);
  if (populate) query = query.populate(populate);

  const isEmptyFilter = Object.keys(filter).length === 0;
  const [rows, total] = await Promise.all([
    query.lean(),
    withTotal ? (isEmptyFilter ? Model.estimatedDocumentCount() : Model.countDocuments(filter)) : undefined,
  ]);

  const hasMore = rows.length > limit;
  if (hasMore) rows.pop();
  return { rows, nextCursor: hasMore ? makeCursor(rows.at(-1), sortField) : null, total };
}

/** The JSON shape of a cursor page: { items, nextCursor, total? }. */
export const cursorResponse = (items, { nextCursor, total }) => ({ items, nextCursor, ...(total !== undefined && { total }) });
