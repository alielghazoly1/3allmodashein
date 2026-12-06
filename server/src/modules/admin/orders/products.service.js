import { ACTIVITY, ORDER_STATUS } from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { deleteImages } from '../../../services/storage.js';
import { logActivity } from '../../../services/activity.js';
import { claimStaffUploads, consumeStaffUploads, releaseStaffUploads } from '../uploads/staffUploads.service.js';

const CHANGED = 'حد تاني عدّل منتجات الطلب ده من شوية — حدّث الصفحة وشوف آخر نسخة قبل ما تعدّل';

/** The version the editor started from: orders saved before the product list have no `productsRev` (= 0). */
const atRev = (rev) => (rev === 0 ? { productsRev: { $in: [0, null] } } : { productsRev: rev });

/**
 * The order's products as the team prepared them (team only): a SHEIN link, photos and/or a note each.
 * The whole list is saved at once, from the version the editor opened (`rev`): if someone saved in between, nothing
 * is overwritten. Photos: the ones the order already has are kept (or moved between products), new ones are this
 * member's uploads (POST /admin/uploads) — the photos taken off the list are deleted from storage once saved.
 * The first save also replaces the bag links split before the product list existed.
 */
export async function saveProducts({ orderId, admin, rev, products }) {
  const order = await Order.findById(orderId).select('status customer products productsRev').lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  if (order.status === ORDER_STATUS.DELIVERED) throw ApiError.conflict('الطلب اتوصل للعميل — مينفعش تعدّل منتجاته');
  if ((order.productsRev ?? 0) !== rev) throw ApiError.conflict(CHANGED, undefined, 'PRODUCTS_CHANGED');

  const savedProducts = new Map();
  const savedImages = new Map();
  for (const product of order.products ?? []) {
    savedProducts.set(String(product._id), product);
    for (const image of product.images ?? []) savedImages.set(String(image._id), image);
  }

  const wanted = products.flatMap((product, index) => product.images.map((id, i) => ({ id, field: `products.${index}.images.${i}` })));
  const newIds = wanted.filter((item) => !savedImages.has(item.id)).map((item) => item.id);
  const claimed = await claimStaffUploads({ adminId: admin._id, orderId: order._id, ids: newIds });
  const missing = wanted.filter((item) => !savedImages.has(item.id) && !claimed.has(item.id));
  if (missing.length) {
    await releaseStaffUploads({ adminId: admin._id, orderId: order._id });
    const message = 'صورة من الصور مبقتش موجودة عندنا — شيلها وارفعها تاني';
    throw new ApiError(422, message, missing.map((item) => ({ field: item.field, message })), 'UPLOAD_MISSING');
  }

  const now = new Date();
  const list = products.map((product) => {
    const before = product.id ? savedProducts.get(product.id) : null;
    return {
      ...(before && { _id: before._id }),
      ...(product.link && { link: product.link }),
      ...(product.note && { note: product.note }),
      qty: product.qty,
      images: product.images.map((id) => savedImages.get(id) ?? { ...claimed.get(id), uploadedBy: admin._id, uploadedAt: now }),
      by: before?.by ?? admin._id,
      at: before?.at ?? now,
    };
  });

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, ...atRev(rev), status: { $ne: ORDER_STATUS.DELIVERED } },
    { $set: { products: list, productsBy: admin._id, productsAt: now }, $inc: { productsRev: 1 }, $unset: { linkSplits: 1 } },
    { returnDocument: 'after', runValidators: true, projection: { _id: 1 } },
  ).catch(async (err) => {
    await releaseStaffUploads({ adminId: admin._id, orderId: order._id });
    throw err;
  });
  if (!updated) {
    await releaseStaffUploads({ adminId: admin._id, orderId: order._id });
    throw ApiError.conflict(CHANGED, undefined, 'PRODUCTS_CHANGED');
  }

  await consumeStaffUploads(newIds);
  const kept = new Set(wanted.map((item) => item.id));
  await deleteImages([...savedImages].filter(([id]) => !kept.has(id)).map(([, image]) => image.publicId));

  await logActivity(admin, ACTIVITY.PRODUCTS_UPDATED, {
    order,
    customer: order.customer,
    details: {
      products: list.length,
      pieces: list.reduce((sum, product) => sum + product.qty, 0),
      photos: list.reduce((sum, product) => sum + product.images.length, 0),
    },
  });
}
