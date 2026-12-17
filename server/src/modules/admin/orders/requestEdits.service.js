import mongoose from 'mongoose';
import {
  ACTIVITY,
  ORDER_EDIT,
  ORDER_LIMITS,
  TEAM_EDIT_STATUSES,
  canTeamEditRequest,
  findOrderLinks,
  orderRequestProblem,
  requestText,
  textWithoutLinks,
} from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { deleteImages, uploadImages } from '../../../services/storage.js';
import { logActivity } from '../../../services/activity.js';
import { attachmentId, latestEdit, requestAt } from '../../orders/requestVersion.js';

/**
 * The team changes what a customer asked for (packages/shared/src/orderEdits.js): the links, the words, the photos —
 * the voice note always stays. Each save is one write, only if the request is still the version the form opened from;
 * it keeps what was there before, so the edit can be shown and undone.
 */

const SELECT = 'status customer links request note requestRev edits';

const changedMeanwhile = () => ApiError.conflict('الطلب اتغيّر من شوية (العميل أو حد من الفريق عدّله) — حدّث الصفحة وشوف الجديد', undefined, 'REQUEST_CHANGED');

async function loadOrder(orderId) {
  const order = await Order.findById(orderId).select(SELECT).lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  if (!canTeamEditRequest(order.status)) throw ApiError.conflict('الطلب اتفرز خلاص — مبقاش ينفع يتعدّل', undefined, 'ORDER_LOCKED');
  return order;
}

const imagesOf = (request) => (request?.attachments ?? []).filter((item) => item.kind === 'image');
const pickImage = ({ publicId, version, format, width, height, bytes }) => ({ kind: 'image', publicId, version, format, width, height, bytes });

/** Every photo an order still shows: in its request, and in the edits kept on it. */
const photosIn = (request, edits) => new Set([request, ...edits.flatMap((edit) => [edit.before?.request, edit.after?.request])].flatMap(imagesOf).map((item) => item.publicId));

/** Saves the new request with the edits, and deletes the photos only the dropped (oldest) edits were showing. */
async function save(order, { request, links, note, edits }) {
  const rev = order.requestRev ?? 0;
  const kept = edits.slice(-ORDER_EDIT.kept);
  const updated = await Order.updateOne(
    { _id: order._id, status: { $in: TEAM_EDIT_STATUSES }, ...requestAt(rev) },
    {
      $set: { links, edits: kept, requestRev: rev + 1, ...(request && { request }), ...(note && { note }) },
      ...((!request || !note) && { $unset: { ...(!request && { request: 1 }), ...(!note && { note: 1 }) } }),
    },
    { runValidators: true },
  );
  if (!updated.matchedCount) throw changedMeanwhile();

  // a photo taken out takes its «لقيتها» mark with it (the desk ignores such a mark anyway)
  await Order.updateOne({ _id: order._id, 'found.0': { $exists: true } }, { $pull: { found: { photo: { $nin: imagesOf(request).map(attachmentId) } } } });

  const still = photosIn(request, kept);
  const gone = [...photosIn(null, edits)].filter((publicId) => !still.has(publicId));
  if (gone.length) await deleteImages(gone);
}

/** PUT /admin/orders/:id/request */
export async function editOrderRequest({ orderId, admin, details = '', keep, reason, rev, files = [] }) {
  const order = await loadOrder(orderId);
  if ((order.requestRev ?? 0) !== rev) throw changedMeanwhile();

  const images = imagesOf(order.request);
  const byId = new Map(images.map((image) => [attachmentId(image), image]));
  if (keep.some((id) => !byId.has(id))) throw changedMeanwhile();
  const keeping = new Set(keep);
  const stay = images.filter((image) => keeping.has(attachmentId(image))); // in the order they were
  const voice = (order.request?.attachments ?? []).filter((item) => item.kind === 'audio');

  const total = stay.length + files.length;
  if (total > ORDER_LIMITS.maxRequestImages) {
    const message = `أقصى عدد ${ORDER_LIMITS.maxRequestImages} صور في الطلب`;
    throw ApiError.unprocessable(message, [{ field: 'images', message }]);
  }
  const problem = orderRequestProblem({ details, images: total, voice: voice.length > 0 });
  if (problem) throw ApiError.unprocessable(problem, [{ field: 'details', message: problem }]);

  const before = requestText(order);
  if (details === before && stay.length === images.length && !files.length) return; // nothing changed

  const uploaded = files.length ? await uploadImages(files.map((file) => file.buffer), { folder: 'orders/products' }) : [];
  const links = findOrderLinks(details).shein;
  const request = { text: details, attachments: [...stay, ...uploaded.map(pickImage), ...voice] };
  const edit = {
    _id: new mongoose.Types.ObjectId(),
    by: admin._id,
    at: new Date(),
    ...(reason && { reason }),
    fromRev: rev,
    rev: rev + 1,
    before: { ...(order.request && { request: order.request }), links: order.links ?? [], ...(order.note && { note: order.note }) },
    after: { request, links },
  };
  try {
    await save(order, { request, links, edits: [...(order.edits ?? []), edit] });
  } catch (err) {
    if (uploaded.length) await deleteImages(uploaded.map((image) => image.publicId));
    throw err;
  }

  const was = new Set(order.links);
  const now = new Set(links);
  await logActivity(admin, ACTIVITY.ORDER_EDITED, {
    order,
    customer: order.customer,
    details: {
      linksAdded: links.filter((link) => !was.has(link)).length,
      linksRemoved: order.links.filter((link) => !now.has(link)).length,
      text: textWithoutLinks(before) !== textWithoutLinks(details),
      photosAdded: uploaded.length,
      photosRemoved: images.length - stay.length,
      ...(reason && { reason }),
    },
  });
}

/**
 * POST /admin/orders/:id/request/revert — puts back what was there before the latest edit, if nobody (the customer, or
 * another edit) changed the request since. Then the edit before it can be undone too.
 */
export async function revertOrderEdit({ orderId, editId, admin }) {
  const order = await loadOrder(orderId);
  const edits = order.edits ?? [];
  const last = latestEdit(order);
  if (!last || String(last._id) !== editId) {
    throw ApiError.conflict('التعديل ده مبقاش ينفع يترجع — الطلب اتغيّر بعده. حدّث الصفحة', undefined, 'EDIT_NOT_LATEST');
  }

  const rev = order.requestRev + 1;
  const previous = edits.findLast((edit) => !edit.revertedAt && edit !== last);
  const { request, links, note } = last.before;
  await save(order, {
    request,
    links,
    note,
    edits: edits.map((edit) => {
      if (edit === last) return { ...edit, revertedAt: new Date(), revertedBy: admin._id };
      // the request is again what the edit before it left: that one can be undone now
      return edit === previous && edit.rev === last.fromRev ? { ...edit, rev } : edit;
    }),
  });
  await logActivity(admin, ACTIVITY.ORDER_EDIT_REVERTED, { order, customer: order.customer });
}
