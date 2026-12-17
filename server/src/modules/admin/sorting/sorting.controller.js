import { z } from 'zod';
import { ORDER_STATUS as S, SORTING, VISUAL, objectIdSchema } from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { cursorPage, cursorQuery, cursorResponse, searchQuery } from '../../../core/http.js';
import { imageUrl } from '../../../services/storage.js';
import { toSortingOrder } from '../../../serializers/order.serializer.js';
import {
  SORTING_POPULATE,
  SORTING_SELECT,
  closestPhotos,
  deskFilter,
  deskSummary,
  fingerprintOf,
  lookupScan,
  markFound,
  photosToFingerprint,
  saveFingerprints,
} from './sorting.service.js';

export const deskQuery = cursorQuery.extend({ q: searchQuery });

/** The orders waiting to be sorted (oldest first), each with its photos — the gallery and the list read the same. */
export async function listDesk(req, res) {
  const { cursor, limit, q } = req.validated.query;
  const page = await cursorPage(Order, {
    filter: await deskFilter(q),
    sortField: 'createdAt',
    direction: 1,
    cursor,
    limit: Math.min(limit, SORTING.pageSize),
    select: SORTING_SELECT,
    populate: SORTING_POPULATE,
  });
  res.json(cursorResponse(page.rows.map(toSortingOrder), page));
}

export async function summary(_req, res) {
  res.json(await deskSummary());
}

const load = (filter) => Order.find(filter).select(SORTING_SELECT).populate(SORTING_POPULATE);

async function sendDeskOrder(res, id) {
  const [order] = await load({ _id: id, status: S.IN_WAREHOUSE }).lean();
  if (!order) throw ApiError.notFound('الطلب ده مش في انتظار الفرز — حدّث الصفحة');
  res.json({ order: toSortingOrder(order) });
}

export async function getDeskOrder(req, res) {
  await sendDeskOrder(res, req.validated.params.id);
}

/** PUT /admin/sorting/orders/:id/found { photo, found, code? } → the order, with what is left */
export async function setFound(req, res) {
  const { id } = req.validated.params;
  await markFound({ orderId: id, admin: req.admin, ...req.validated.body });
  await sendDeskOrder(res, id);
}

export const scanQuery = z.object({ code: z.string({ error: 'مفيش كود' }).min(1).max(SORTING.maxCodeLength) });

/** Photos of orders, in the order `matches` gives them: [{ photo, order, score }]. */
async function photoMatches(matches) {
  if (!matches.length) return [];
  const orders = (await load({ _id: { $in: [...new Set(matches.map((match) => String(match.order)))] } }).lean()).map(toSortingOrder);
  const byId = new Map(orders.map((order) => [order.id, order]));
  return matches.flatMap((match) => {
    const order = byId.get(String(match.order));
    const photo = order?.photos.find((item) => item.id === match.id);
    return photo ? [{ id: photo.id, score: Math.round(match.score * 1000) / 1000, order }] : [];
  });
}

/**
 * GET /admin/sorting/scan?code= — a barcode or QR code: the waiting orders it belongs to, and — a code scanned on a
 * piece before — the photos still to find that look like that piece (the same product, another customer).
 */
export async function scan(req, res) {
  const { filter, photos } = await lookupScan(req.validated.query.code);
  const orders = filter ? (await load(filter).sort({ createdAt: 1 }).limit(SORTING.pageSize).lean()).map(toSortingOrder) : [];
  const known = photos.length ? await fingerprintOf(photos[0]) : null;
  const similar = known ? (await closestPhotos(known, 12)).filter((match) => match.score >= 0.75) : [];
  res.json({ orders, similar: await photoMatches(similar) });
}

/** POST /admin/sorting/search { vector } — the photos still to find closest to the piece in hand. */
export async function searchByPhoto(req, res) {
  const matches = await closestPhotos(Buffer.from(req.validated.body.vector, 'base64'));
  res.json({ items: await photoMatches(matches) });
}

export const missingQuery = z.object({ limit: z.coerce.number().int().min(1).max(60).catch(24) });

/** GET /admin/sorting/vectors/missing — photos without a fingerprint yet, for this device to make. */
export async function missingVectors(req, res) {
  const { items, left, total } = await photosToFingerprint(req.validated.query.limit);
  res.json({ version: VISUAL.version, left, total, items: items.map(({ id, image }) => ({ id, url: imageUrl(image, 'thumb') })) });
}

/** POST /admin/sorting/vectors { version, items: [{ id, vector }] } */
export async function storeVectors(req, res) {
  res.json({ saved: await saveFingerprints({ items: req.validated.body.items, admin: req.admin }) });
}

export const orderParams = z.object({ id: objectIdSchema });
