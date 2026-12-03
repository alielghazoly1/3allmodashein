import { z } from 'zod';
import mongoose from 'mongoose';
import { ORDER_LIMITS, ORDER_STATUS } from '@3allmoda/shared';
import { Order } from '../../models/Order.js';
import { ApiError } from '../../core/ApiError.js';
import { cursorPage, cursorQuery, cursorResponse } from '../../core/http.js';
import { deleteImages, uploadImage } from '../../services/storage.js';
import { toCustomerOrder, toCustomerOrderSummary } from '../../serializers/order.serializer.js';
import * as orderService from './order.service.js';

const SUMMARY_FIELDS = 'code status links photos.publicId createdAt updatedAt';

/** A customer can only ever load their own orders. */
async function findMyOrder(req) {
  const order = await Order.findOne({ _id: req.validated.params.id, customer: req.customer._id }).lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  return order;
}

/** Tabs on "My orders": everything, still moving, delivered, payment rejected. */
const SCOPES = {
  all: {},
  active: { status: { $nin: [ORDER_STATUS.DELIVERED, ORDER_STATUS.REJECTED] } },
  delivered: { status: ORDER_STATUS.DELIVERED },
  rejected: { status: ORDER_STATUS.REJECTED },
};

export const myOrdersQuery = cursorQuery.extend({
  scope: z.enum(Object.keys(SCOPES)).catch('all'),
});

async function countByScope(customerId) {
  const rows = await Order.aggregate([
    { $match: { customer: new mongoose.Types.ObjectId(String(customerId)) } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = Object.fromEntries(rows.map((row) => [row._id, row.count]));
  const all = rows.reduce((sum, row) => sum + row.count, 0);
  const delivered = byStatus[ORDER_STATUS.DELIVERED] ?? 0;
  const rejected = byStatus[ORDER_STATUS.REJECTED] ?? 0;
  return { all, active: all - delivered - rejected, delivered, rejected };
}

/** Newest first, `limit` at a time (scrolling loads more). The tab counters come with the first page. */
export async function listMyOrders(req, res) {
  const { cursor, limit, scope } = req.validated.query;
  const filter = { customer: req.customer._id, ...SCOPES[scope] };

  const [page, counts] = await Promise.all([
    cursorPage(Order, { filter, sortField: 'createdAt', cursor, limit, select: SUMMARY_FIELDS }),
    cursor ? undefined : countByScope(req.customer._id),
  ]);

  res.json({ ...cursorResponse(page.rows.map(toCustomerOrderSummary), page), ...(counts && { counts }) });
}

export async function getMyOrder(req, res) {
  res.json({ order: toCustomerOrder(await findMyOrder(req)) });
}

export async function createOrder(req, res) {
  const { links, note } = req.validated.body;

  const pending = await Order.countDocuments({ customer: req.customer._id, status: ORDER_STATUS.PENDING });
  if (pending >= ORDER_LIMITS.maxPendingPerCustomer) {
    throw ApiError.tooMany(
      `عندك ${pending} طلب لسه بيتراجع — استنى لحد ما نأكد شوية منهم، أو كلم خدمة العملاء لو مستعجل`,
      'PENDING_LIMIT',
    );
  }

  const receipt = await uploadImage(req.file.buffer, { folder: 'receipts' });
  try {
    const order = await orderService.createOrder({ customerId: req.customer._id, links, note, receipt });
    res.status(201).json({ order: toCustomerOrder(order) });
  } catch (err) {
    await deleteImages([receipt.publicId]);
    throw err;
  }
}

export async function resubmitReceipt(req, res) {
  const order = await findMyOrder(req);
  if (order.status !== ORDER_STATUS.REJECTED) throw ApiError.conflict('الطلب ده مش محتاج وصل جديد');

  const receipt = await uploadImage(req.file.buffer, { folder: 'receipts' });
  try {
    const updated = await orderService.resubmitReceipt(order, receipt);
    res.json({ order: toCustomerOrder(updated) });
  } catch (err) {
    await deleteImages([receipt.publicId]);
    throw err;
  }
}
