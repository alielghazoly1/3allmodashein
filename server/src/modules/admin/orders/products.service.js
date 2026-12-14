import { ACTIVITY, ORDER_LIMITS, ORDER_STATUS, sameSheinProduct } from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { deleteImages } from '../../../services/storage.js';
import { logActivity } from '../../../services/activity.js';
import { imageRef } from '../../../services/requestImages.js';
import { claimStaffUploads, consumeStaffUploads, releaseStaffUploads } from '../uploads/staffUploads.service.js';

const CHANGED = 'حد تاني عدّل منتجات الطلب ده من شوية — حدّث الصفحة وشوف آخر نسخة قبل ما تعدّل';

/** The version the editor started from: orders saved before the product list have no `productsRev` (= 0). */
const atRev = (rev) => (rev === 0 ? { productsRev: { $in: [0, null] } } : { productsRev: rev });

const DELIVERED = 'الطلب اتوصل للعميل — مينفعش تعدّل منتجاته';
const PHOTO_GONE = 'صورة العميل دي مبقتش في الطلب — حدّث الصفحة';

/** The refs of the photos the customer sent (what a product's `photo` can name). */
const photoRefs = (order) => (order.request?.attachments ?? []).filter((item) => item.kind === 'image').map(imageRef);

/**
 * The order's products as the team prepared them (team only): a SHEIN link, photos and/or a note each.
 * The whole list is saved at once, from the version the editor opened (`rev`): if someone saved in between, nothing
 * is overwritten. Photos: the ones the order already has are kept (or moved between products), new ones are this
 * member's uploads (POST /admin/uploads) — the photos taken off the list are deleted from storage once saved.
 * The first save also replaces the bag links split before the product list existed.
 */
export async function saveProducts({ orderId, admin, rev, products }) {
  const order = await Order.findById(orderId).select('status customer products productsRev request.attachments.kind request.attachments.publicId').lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  if (order.status === ORDER_STATUS.DELIVERED) throw ApiError.conflict(DELIVERED);
  if ((order.productsRev ?? 0) !== rev) throw ApiError.conflict(CHANGED, undefined, 'PRODUCTS_CHANGED');

  const refs = new Set(photoRefs(order));
  const gone = products.map((product, index) => ({ product, index })).filter(({ product }) => product.photo && !refs.has(product.photo));
  if (gone.length) throw new ApiError(422, PHOTO_GONE, gone.map(({ index }) => ({ field: `products.${index}.photo`, message: PHOTO_GONE })), 'VALIDATION_ERROR');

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
      ...(product.photo && { photo: product.photo }),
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

/**
 * A photo the customer sent becomes a product of the split, with the SHEIN link of the product it shows (the team
 * opens the customer's bag and puts each product's link on its photo):
 *   the photo already has its product → its link changes
 *   a product of the list is the same SHEIN product (goods id) and has no photo → the photo joins it (no double)
 *   else → a new product: the link + the photo
 * `link: null` → the photo leaves its product (taken off the list when the photo and the link were all it had).
 * One atomic save from the list's version, like the editor's (someone saving in between → refresh).
 */
export async function linkPhoto({ orderId, ref, admin, link }) {
  const order = await Order.findById(orderId)
    .select('status customer products productsRev linkSplits request.attachments.kind request.attachments.publicId request.attachments.link')
    .lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  if (order.status === ORDER_STATUS.DELIVERED) throw ApiError.conflict(DELIVERED);
  const attachments = order.request?.attachments ?? [];
  const index = attachments.findIndex((item) => item.kind === 'image' && imageRef(item) === ref);
  if (index === -1) throw ApiError.notFound(PHOTO_GONE, undefined, 'IMAGE_GONE');
  const products = order.products ?? [];
  if (!products.length && (order.linkSplits ?? []).length) {
    throw ApiError.conflict('الطلب ده متقسم بالطريقة القديمة — افتح «تقسيم المنتجات» واحفظه مرة الأول', undefined, 'PRODUCTS_LEGACY');
  }

  const now = new Date();
  const current = products.findIndex((product) => product.photo === ref);
  let list = products;
  let number = null;
  if (link) {
    const joined = current === -1 ? products.findIndex((product) => !product.photo && sameSheinProduct(product.link, link)) : -1;
    if (current !== -1) {
      if (products[current].link === link) return;
      list = products.map((product, i) => (i === current ? { ...product, link } : product));
      number = current + 1;
    } else if (joined !== -1) {
      list = products.map((product, i) => (i === joined ? { ...product, photo: ref } : product));
      number = joined + 1;
    } else {
      if (products.length >= ORDER_LIMITS.maxProducts) throw ApiError.conflict(`أقصى عدد ${ORDER_LIMITS.maxProducts} منتج في الطلب`);
      list = [...products, { link, photo: ref, qty: 1, images: [], by: admin._id, at: now }];
      number = list.length;
    }
  } else {
    if (current === -1 && !attachments[index].link) return;
    if (current !== -1) {
      const product = products[current];
      const keep = product.note || product.images?.length;
      list = keep ? products.map((item, i) => (i === current ? { ...item, photo: undefined } : item)) : products.filter((_, i) => i !== current);
    }
  }

  const path = `request.attachments.${index}`;
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, ...atRev(order.productsRev ?? 0), status: { $ne: ORDER_STATUS.DELIVERED }, [`${path}.publicId`]: attachments[index].publicId },
    {
      $set: { products: list, productsBy: admin._id, productsAt: now },
      $inc: { productsRev: 1 },
      // the older way of tying a photo to a link: the product holds it now
      $unset: { [`${path}.link`]: 1, [`${path}.linkedBy`]: 1, [`${path}.linkedAt`]: 1 },
    },
    { returnDocument: 'after', runValidators: true, projection: { _id: 1 } },
  );
  if (!updated) throw ApiError.conflict(CHANGED, undefined, 'PRODUCTS_CHANGED');
  await logActivity(admin, ACTIVITY.PHOTO_LINKED, { order, customer: order.customer, details: { linked: Boolean(link), ...(number && { product: number }) } });
}

const NOT_SPLITTABLE = new Set([ORDER_STATUS.REJECTED, ORDER_STATUS.DELIVERED]);

/**
 * «تأكيد التقسيم» — whoever splits confirms the list (as seen at version `rev`) is what to buy: its own step, apart
 * from the payment reviewer confirming the money. Saving the list again later keeps it, marked as edited after.
 */
export async function confirmSplit({ orderId, admin, rev }) {
  const order = await Order.findById(orderId).select('status customer products.qty productsRev split payment.orderPriceSar payment.sarRate').lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  if (NOT_SPLITTABLE.has(order.status)) throw ApiError.conflict('مينفعش تأكد تقسيم طلب مرفوض أو اتوصل');
  const products = order.products ?? [];
  if (!products.length) throw ApiError.conflict('قسّم الطلب لمنتجات الأول، وبعدين أكّد التقسيم', undefined, 'SPLIT_EMPTY');
  if (order.payment?.orderPriceSar == null || order.payment?.sarRate == null) {
    throw ApiError.conflict('اكتب سعر الأوردر بالريال وسعر الريال في التقسيم الأول، وبعدين أكّد', undefined, 'SPLIT_UNPRICED');
  }
  if ((order.productsRev ?? 0) !== rev) throw ApiError.conflict(CHANGED, undefined, 'PRODUCTS_CHANGED');
  if (order.split?.confirmedAt && order.split.rev === rev) return;

  const updated = await Order.updateOne(
    { _id: order._id, ...atRev(rev), status: { $nin: [...NOT_SPLITTABLE] } },
    { $set: { split: { confirmedAt: new Date(), confirmedBy: admin._id, rev } } },
  );
  if (!updated.modifiedCount) throw ApiError.conflict(CHANGED, undefined, 'PRODUCTS_CHANGED');
  await logActivity(admin, ACTIVITY.SPLIT_CONFIRMED, {
    order,
    customer: order.customer,
    details: { products: products.length, pieces: products.reduce((sum, product) => sum + (product.qty ?? 1), 0) },
  });
}

/** The confirmation taken back (the split needs another look). */
export async function unconfirmSplit({ orderId, admin }) {
  const order = await Order.findById(orderId).select('status customer split').lean();
  if (!order) throw ApiError.notFound('الطلب ده مش موجود');
  if (!order.split?.confirmedAt) return;
  if (![ORDER_STATUS.PENDING, ORDER_STATUS.PAYMENT_VERIFIED].includes(order.status)) {
    throw ApiError.conflict('الطلب اتطلب من شين خلاص — مينفعش تلغي تأكيد تقسيمه', undefined, 'SPLIT_LOCKED');
  }
  await Order.updateOne({ _id: order._id }, { $unset: { split: 1 } });
  await logActivity(admin, ACTIVITY.SPLIT_UNCONFIRMED, { order, customer: order.customer });
}
