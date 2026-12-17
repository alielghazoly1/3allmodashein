import { z } from 'zod';
import mongoose from 'mongoose';
import {
  ORDER_LIMITS,
  ORDER_STATUS,
  ORDER_STATUS_LIST,
  canCustomerEditAddress,
  canCustomerEditRequest,
  findOrderLinks,
  orderRequestProblem,
} from '@3allmoda/shared';
import { Order } from '../../models/Order.js';
import { ApiError } from '../../core/ApiError.js';
import { cursorPage, cursorQuery, cursorResponse } from '../../core/http.js';
import { logger } from '../../config/logger.js';
import { deleteImages, uploadImage } from '../../services/storage.js';
import { toCustomerOrder, toCustomerOrderSummary } from '../../serializers/order.serializer.js';
import { requestAt } from './requestVersion.js';
import * as orderService from './order.service.js';
import {
  claimOrderUploads,
  consumeOrderUploads,
  discardOrderUpload,
  releaseOrderUploads,
  storeOrderUpload,
  sweepExpiredOrderUploads,
  toOrderUpload,
} from './uploads.service.js';

const SUMMARY_FIELDS = 'code status links request.attachments.kind photos.publicId createdAt updatedAt';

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

/** Anti-spam: customers can have many orders under review, not endless ones. */
async function assertCanOrder(customerId) {
  const pending = await Order.countDocuments({ customer: customerId, status: ORDER_STATUS.PENDING });
  if (pending >= ORDER_LIMITS.maxPendingPerCustomer) {
    throw ApiError.tooMany(
      `عندك ${pending} طلب لسه بيتراجع — استنى لحد ما نأكد شوية منهم، أو كلم خدمة العملاء لو مستعجل`,
      'PENDING_LIMIT',
    );
  }
}

/**
 * POST /orders/uploads — one file of the order being prepared (the receipt, a photo or the voice note), stored the
 * moment it is picked: the order itself then goes in an instant, and a weak network only ever retries one file.
 */
export async function uploadOrderFile(req, res) {
  const { purpose, waveform } = req.validated.body;
  const upload = await storeOrderUpload({ customerId: req.customer._id, purpose, file: req.file, waveform });
  res.status(201).json({ upload: toOrderUpload(upload) });

  // now and then, files nobody sent are deleted (never slows the answer above, never fails it)
  await sweepExpiredOrderUploads().catch((err) => logger.warn({ err }, 'Could not clean up abandoned order files'));
}

/** DELETE /orders/uploads/:id — the customer took a file off the page. */
export async function discardOrderFile(req, res) {
  await discardOrderUpload({ customerId: req.customer._id, uploadId: req.validated.params.id });
  res.status(204).end();
}

/**
 * POST /orders. The page names its files (uploaded already) and sends what the customer wrote; the SHEIN links in it
 * become the order's links. Sent again with the same draftId (a double tap, a retry after the answer got lost on a
 * weak network) → the order already made, never a second one.
 */
export async function createOrder(req, res) {
  if (req.file) return createOrderFromOlderPage(req, res);

  const customerId = req.customer._id;
  const { draftId, receipt, details, images, voice, address } = req.validated.body;

  const made = await Order.findOne({ customer: customerId, draftId }).lean();
  if (made) return res.json({ order: toCustomerOrder(made) });

  await assertCanOrder(customerId);
  let files;
  try {
    files = await claimOrderUploads({ customerId, draftId, receipt, images, voice });
  } catch (err) {
    // the same draft, sent twice at the same moment: the other request made the order and took its files already
    const twin = err?.code === 'UPLOAD_MISSING' ? await Order.findOne({ customer: customerId, draftId }).lean() : null;
    if (twin) return res.json({ order: toCustomerOrder(twin) });
    throw err;
  }
  const request = {
    text: details,
    attachments: [...files.images.map((media) => ({ kind: 'image', ...media })), ...(files.voice ? [{ kind: 'audio', ...files.voice }] : [])],
  };

  let order;
  let twin = null;
  try {
    order = await orderService.createOrder({ customerId, draftId, links: findOrderLinks(details).shein, request, receipt: files.receipt, address });
  } catch (err) {
    // the same draft, sent twice at the same moment: the other request made it
    if (err?.code === 11000 && err.keyPattern?.draftId) twin = await Order.findOne({ customer: customerId, draftId }).lean();
    if (!twin) {
      await releaseOrderUploads({ customerId, draftId });
      throw err;
    }
  }

  await consumeOrderUploads({ customerId, ids: files.ids });
  res.status(twin ? 200 : 201).json({ order: toCustomerOrder(twin ?? order) });
}

/** A page opened before the free text box: the receipt comes as a file, with the links typed one by one + notes. */
async function createOrderFromOlderPage(req, res) {
  const { links, note, address } = req.validated.body;
  await assertCanOrder(req.customer._id);

  const receipt = await uploadImage(req.file.buffer, { folder: 'receipts' });
  try {
    const order = await orderService.createOrder({ customerId: req.customer._id, links, note, receipt, address });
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

/* ───────────── the customer changes their order after sending it ───────────── */

const REQUEST_EDITABLE = ORDER_STATUS_LIST.filter(canCustomerEditRequest);
const ADDRESS_EDITABLE = ORDER_STATUS_LIST.filter(canCustomerEditAddress);

/**
 * PATCH /orders/:id/request — the links and what they want under them, until the payment is confirmed (the photos and
 * the voice note stay). The order's SHEIN links follow the new text. Saved only if the order is still editable at
 * that very moment (the payment check can't happen in between unseen).
 */
export async function editRequest(req, res) {
  const order = await findMyOrder(req);
  if (!canCustomerEditRequest(order.status)) {
    throw ApiError.conflict('دفع الطلب ده اتأكد خلاص — مبقاش ينفع تعدّله. لو محتاج تغيّر حاجة كلّم خدمة العملاء', undefined, 'ORDER_LOCKED');
  }

  const { details = '', rev = order.requestRev ?? 0 } = req.validated.body;
  const changed = () => ApiError.conflict('طلبك اتعدّل من شوية — حدّث الصفحة وشوف الجديد قبل ما تعدّل', undefined, 'REQUEST_CHANGED');
  if (rev !== (order.requestRev ?? 0)) throw changed();
  const attachments = order.request?.attachments ?? [];
  const problem = orderRequestProblem({
    details,
    images: attachments.filter((item) => item.kind === 'image').length,
    voice: attachments.some((item) => item.kind === 'audio'),
  });
  if (problem) throw ApiError.unprocessable(problem, [{ field: 'details', message: problem }]);

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, customer: req.customer._id, status: { $in: REQUEST_EDITABLE }, ...requestAt(rev) },
    { $set: { request: { text: details, attachments }, links: findOrderLinks(details).shein, requestEditedAt: new Date(), requestRev: rev + 1 } },
    { returnDocument: 'after', runValidators: true },
  ).lean();
  if (!updated && canCustomerEditRequest((await findMyOrder(req)).status)) throw changed(); // the team edited it just now
  if (!updated) throw ApiError.conflict('دفع الطلب اتأكد من شوية — مبقاش ينفع تعدّله', undefined, 'ORDER_LOCKED');
  res.json({ order: toCustomerOrder(updated) });
}

/** PATCH /orders/:id/address — where to ship it, until the order reaches the warehouse. The next order starts with it. */
export async function editAddress(req, res) {
  const order = await findMyOrder(req);
  if (!canCustomerEditAddress(order.status)) {
    throw ApiError.conflict('طلبك وصل مخازننا — مبقاش ينفع تغيّر العنوان. لو محتاج تغيّره كلّم خدمة العملاء', undefined, 'ORDER_LOCKED');
  }

  const { address } = req.validated.body;
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, customer: req.customer._id, status: { $in: ADDRESS_EDITABLE } },
    { $set: { address, addressEditedAt: new Date() } },
    { returnDocument: 'after', runValidators: true },
  ).lean();
  if (!updated) throw ApiError.conflict('طلبك وصل مخازننا من شوية — مبقاش ينفع تغيّر العنوان', undefined, 'ORDER_LOCKED');

  await orderService.rememberAddress(req.customer._id, address);
  res.json({ order: toCustomerOrder(updated) });
}
