import {
  ORDER_STATUS,
  PERMISSIONS,
  canCustomerEditAddress,
  canCustomerEditRequest,
  canSeeReceipt,
  customerStatus,
  isSplitConfirmed,
  orderBalance,
} from '@3allmoda/shared';
import { audioUrl, imageUrl } from '../services/storage.js';
import { imageRef } from '../services/requestImages.js';

/**
 * Serializers decide exactly which fields leave the server (whitelist).
 * Customers never see internal amounts or staff names; admins without
 * `finance:read` (e.g. the sorting team) never see receipts or money.
 */

const idOf = (value) => (value ? String(value._id ?? value) : null);

const toImage = (image) =>
  image?.publicId
    ? {
        url: imageUrl(image, 'full'),
        thumbUrl: imageUrl(image, 'thumb'),
        width: image.width ?? null,
        height: image.height ?? null,
        uploadedAt: image.uploadedAt ?? null,
      }
    : null;

/**
 * What the customer asked for, as they wrote it: { text, images, voice } — null for orders sent before the free text
 * box (those have `links` + `note`). Seen by the customer and by every team member who can open the order.
 */
const toRequest = (request, { products } = {}) => {
  if (!request) return null;
  const attachments = request.attachments ?? [];
  const voice = attachments.find((item) => item.kind === 'audio');
  return {
    text: request.text ?? '',
    images: attachments.filter((item) => item.kind === 'image').map((item) => (products ? toTeamPhoto(item, products) : toImage(item))),
    voice: voice ? { url: audioUrl(voice), duration: voice.duration ?? null, waveform: voice.waveform ?? [] } : null,
  };
};

/**
 * A photo the customer sent, as the team sees it: `ref` (how the dashboard names it), and the product of the split
 * made from it — its number and SHEIN link (a photo tied the older way has its link only).
 */
const toTeamPhoto = (item, products) => {
  const ref = imageRef(item);
  const index = products.findIndex((product) => product.photo === ref);
  const product = index === -1 ? null : products[index];
  return {
    ...toImage(item),
    ref,
    product: product ? { id: idOf(product), number: index + 1 } : null,
    link: (product ? product.link : item.link) ?? null,
    linkedBy: (product ? product.by?.name : item.linkedBy?.name) ?? null,
  };
};

/** How many photos the customer sent, and whether there is a voice note (lists). */
const requestCounts = (order) => {
  const attachments = order.request?.attachments ?? [];
  return { imagesCount: attachments.filter((item) => item.kind === 'image').length, hasVoice: attachments.some((item) => item.kind === 'audio') };
};

const customerRef = (customer) =>
  customer?.name ? { id: idOf(customer), name: customer.name, phone: customer.phone } : { id: idOf(customer) };

const canSeeFinance = (admin) => admin.permissions.includes(PERMISSIONS.FINANCE_READ);

/** Where the order goes (null: an order sent before the address was asked for). */
const toAddress = (address) => (address?.governorate ? { governorate: address.governorate, area: address.area, details: address.details } : null);

/** The customer sees the waybill once the order is with the courier. */
const SHIPPED = new Set([ORDER_STATUS.SHIPPING, ORDER_STATUS.DELIVERED]);

/** The GSH an order was bought in (when it is populated: number, stage). */
const batchRef = (batch) => (batch ? { id: idOf(batch), number: batch.number ?? null, stage: batch.stage ?? null } : null);

/* ───────────── customer ───────────── */

/* The customer sees their journey without the team's GSH step: an order bought on SHEIN is still «تم التحقق من الدفع». */

export const toCustomerOrderSummary = (order) => ({
  id: idOf(order),
  code: order.code,
  status: customerStatus(order.status),
  linksCount: order.links?.length ?? 0,
  ...requestCounts(order),
  photosCount: order.photos?.length ?? 0,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

/**
 * What the customer still pays when the order is delivered — once the payment is confirmed and its price and rate
 * are written: their deposit, the order's total and the rest (never the riyal price nor the rate).
 */
const customerBalance = (order) => {
  if ([ORDER_STATUS.PENDING, ORDER_STATUS.REJECTED].includes(order.status)) return null;
  const balance = orderBalance(order.payment);
  return balance && { paid: balance.paid, total: balance.total, remaining: balance.remaining };
};

export const toCustomerOrder = (order) => ({
  id: idOf(order),
  code: order.code,
  status: customerStatus(order.status),
  /** What they can still change: the request until the payment is confirmed, the address until it reaches the warehouse. */
  editable: { request: canCustomerEditRequest(order.status), address: canCustomerEditAddress(order.status) },
  links: [...order.links],
  request: toRequest(order.request),
  note: order.note ?? '',
  address: toAddress(order.address),
  receipt: toImage(order.receipt),
  balance: customerBalance(order),
  photos: (order.photos ?? []).map(toImage),
  waybill: SHIPPED.has(order.status) ? toImage(order.shipment?.waybill) : null,
  rejectionReason: order.status === ORDER_STATUS.REJECTED ? (order.payment?.rejectionReason ?? '') : null,
  timeline: (order.timeline ?? [])
    .filter((entry) => entry.status !== ORDER_STATUS.ORDERED)
    .map((entry) => ({ status: entry.status, note: entry.note ?? '', at: entry.at })),
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

/* ───────────── admin ───────────── */

const toPayment = (payment = {}) => ({
  receivedAmount: payment.receivedAmount ?? null,
  /** The order's price on SHEIN, in Saudi riyals, and the pounds of one riyal for this order. */
  orderPriceSar: payment.orderPriceSar ?? null,
  sarRate: payment.sarRate ?? null,
  /** total, deposit share, what is left to pay on delivery (null until the price and the rate are written). */
  balance: orderBalance(payment),
  verifiedAt: payment.verifiedAt ?? null,
  verifiedBy: payment.verifiedBy?.name ?? null,
});

/** The shipping team's own reference of the shipment (team only). */
const toShipmentInfo = (shipment = {}) => ({
  reference: shipment.reference ?? '',
  note: shipment.note ?? '',
  updatedBy: shipment.updatedBy?.name ?? null,
  updatedAt: shipment.updatedAt ?? null,
});

/** The latest step and who did it (null `by` = the customer, e.g. uploading the receipt). */
const lastStep = (timeline = []) => {
  const entry = timeline.at(-1);
  if (!entry) return null;
  return { status: entry.status, at: entry.at, by: entry.by?.name ?? null };
};

/** Every step done by the team, in order: who verified the payment, who sorted, who shipped… */
const staffSteps = (timeline = []) =>
  timeline.filter((entry) => entry.by).map((entry) => ({ status: entry.status, at: entry.at, by: { id: idOf(entry.by), name: entry.by.name ?? null } }));

/** How many products the team prepared, and how many pieces in all (lists: only `products.qty` is loaded). */
const productCounts = (order) => {
  const products = order.products ?? [];
  return { productsCount: products.length, pieces: products.reduce((sum, product) => sum + (product.qty ?? 1), 0) };
};

const toWaybill = (waybill) => (waybill?.publicId ? { ...toImage(waybill), uploadedBy: waybill.uploadedBy?.name ?? null } : null);

export const toAdminOrderRow = (order, admin) => ({
  id: idOf(order),
  code: order.code,
  status: order.status,
  customer: customerRef(order.customer),
  address: toAddress(order.address),
  batch: batchRef(order.batch),
  linksCount: order.links?.length ?? 0,
  ...requestCounts(order),
  ...productCounts(order),
  photosCount: order.photos?.length ?? 0,
  waybill: toWaybill(order.shipment?.waybill),
  shipment: toShipmentInfo(order.shipment),
  openShortages: order.openShortages ?? 0,
  splitConfirmed: isSplitConfirmed(order), // may it enter a GSH
  receivedAmount: canSeeFinance(admin) ? (order.payment?.receivedAmount ?? null) : undefined,
  lastStep: lastStep(order.timeline),
  steps: staffSteps(order.timeline),
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

const toProduct = (product, photos) => ({
  id: idOf(product),
  link: product.link ?? '',
  note: product.note ?? '',
  qty: product.qty ?? 1,
  images: (product.images ?? []).map((image) => ({ id: idOf(image), ...toImage(image) })),
  /** The customer's photo it was made from (null: none, or the customer took it off their request). */
  photo: product.photo && photos.has(product.photo) ? { ref: product.photo, ...toImage(photos.get(product.photo)) } : null,
  by: product.by?.name ?? null,
  at: product.at ?? null,
});

/**
 * Bag links split by the payment reviewer before the product list existed, shown as products (without an id: saving
 * the list for the first time makes them real products and drops the old splits).
 */
const legacyProducts = (order) =>
  (order.linkSplits ?? [])
    .map((split) => ({ split, index: order.links.indexOf(split.source) }))
    .filter(({ index }) => index !== -1)
    .sort((a, b) => a.index - b.index)
    .flatMap(({ split }) =>
      (split.products ?? []).map((product) => ({
        id: null,
        link: product.link,
        note: product.note ?? '',
        qty: product.qty ?? 1,
        images: [],
        photo: null,
        by: split.by?.name ?? null,
        at: split.at ?? null,
      })),
    );

/** What to buy, as the team prepared it — team only (customers keep seeing what they sent). */
const toProducts = (order) => {
  const saved = order.products ?? [];
  const legacy = !saved.length && (order.linkSplits ?? []).length > 0;
  const photos = new Map((order.request?.attachments ?? []).filter((item) => item.kind === 'image').map((item) => [imageRef(item), item]));
  return {
    products: legacy ? legacyProducts(order) : saved.map((product) => toProduct(product, photos)),
    productsLegacy: legacy,
    productsRev: order.productsRev ?? 0,
    productsBy: order.productsBy?.name ?? null,
    productsAt: order.productsAt ?? null,
  };
};

/** «النواقص» (team only): open ones first is the page's choice — here, in the order they were written. */
const toShortage = (shortage) => ({
  id: idOf(shortage),
  product: shortage.product ? idOf(shortage.product) : null,
  productLink: shortage.productLink ?? null,
  what: shortage.what,
  qty: shortage.qty ?? 1,
  by: shortage.by?.name ?? null,
  at: shortage.at ?? null,
  resolved: Boolean(shortage.resolvedAt),
  resolution: shortage.resolution ?? null,
  resolvedBy: shortage.resolvedBy?.name ?? null,
  resolvedAt: shortage.resolvedAt ?? null,
});

/**
 * The order's two confirmations, each its own step and person: the money arrived (the payment reviewer) and the
 * split is what to buy (whoever splits). `edited`: the list was saved again after it was confirmed.
 */
const toConfirmations = (order) => ({
  paymentCheck: order.payment?.verifiedAt ? { at: order.payment.verifiedAt, by: order.payment.verifiedBy?.name ?? null } : null,
  split: order.split?.confirmedAt
    ? { at: order.split.confirmedAt, by: order.split.confirmedBy?.name ?? null, edited: (order.productsRev ?? 0) > (order.split.rev ?? 0) }
    : null,
});

export const toAdminOrder = (order, admin) => {
  const finance = canSeeFinance(admin);
  return {
    id: idOf(order),
    code: order.code,
    status: order.status,
    customer: customerRef(order.customer),
    address: toAddress(order.address),
    batch: order.batch
      ? {
          ...batchRef(order.batch),
          trackingNumber: order.batch.tracking?.number ?? null,
          shippingMethod: order.batch.shippingMethod ?? null,
        }
      : null,
    links: [...order.links],
    ...toProducts(order),
    request: toRequest(order.request, { products: order.products ?? [] }),
    note: order.note ?? '',
    shortages: (order.shortages ?? []).map(toShortage),
    openShortages: order.openShortages ?? 0,
    /** The customer changed their request / address after sending it (null: never). */
    requestEditedAt: order.requestEditedAt ?? null,
    addressEditedAt: order.addressEditedAt ?? null,
    waybill: toWaybill(order.shipment?.waybill),
    shipment: toShipmentInfo(order.shipment),
    rejectionReason: order.payment?.rejectionReason ?? null,
    photos: (order.photos ?? []).map((photo) => ({ ...toImage(photo), uploadedBy: photo.uploadedBy?.name ?? null })),
    timeline: (order.timeline ?? []).map((entry) => ({
      status: entry.status,
      note: entry.note ?? '',
      at: entry.at,
      by: entry.by ? { id: idOf(entry.by), name: entry.by.name ?? null } : null,
    })),
    ...toConfirmations(order),
    // the money of the order: whoever sees money, and whoever splits it (they price it and see what is left)
    payment: canSeeReceipt(admin.permissions) ? toPayment(order.payment) : null,
    receipt: canSeeReceipt(admin.permissions) ? toImage(order.receipt) : null,
    previousReceipts: finance ? (order.previousReceipts ?? []).map(toImage) : [],
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
};
