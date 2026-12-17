import {
  ORDER_STATUS,
  PERMISSIONS,
  TEAM_ONLY_STATUSES,
  canCustomerEditAddress,
  canCustomerEditRequest,
  canSeeReceipt,
  customerStatus,
  isReadyToBuy,
  orderBalance,
} from '@3allmoda/shared';
import { audioUrl, imageUrl } from '../services/storage.js';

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
const toRequest = (request) => {
  if (!request) return null;
  const attachments = request.attachments ?? [];
  const voice = attachments.find((item) => item.kind === 'audio');
  return {
    text: request.text ?? '',
    images: attachments.filter((item) => item.kind === 'image').map(toImage),
    voice: voice ? { url: audioUrl(voice), duration: voice.duration ?? null, waveform: voice.waveform ?? [] } : null,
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

/*
 * The customer sees their journey without the team's own steps: a priced order, or one bought on SHEIN, is still
 * «تم التحقق من الدفع» for them.
 */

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
    .filter((entry) => !TEAM_ONLY_STATUSES.includes(entry.status))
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
  itemsCount: order.payment?.itemsCount ?? null, // how many products (written with the price) — not money: everyone
  photosCount: order.photos?.length ?? 0,
  waybill: toWaybill(order.shipment?.waybill),
  shipment: toShipmentInfo(order.shipment),
  openShortages: order.openShortages ?? 0,
  readyToBuy: isReadyToBuy(order), // priced: may it enter a GSH
  receivedAmount: canSeeFinance(admin) ? (order.payment?.receivedAmount ?? null) : undefined,
  lastStep: lastStep(order.timeline),
  steps: staffSteps(order.timeline),
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

/** «النواقص» (team only): open ones first is the page's choice — here, in the order they were written. */
const toShortage = (shortage) => ({
  id: idOf(shortage),
  productLink: shortage.productLink ?? null, // older shortages, tied to a product of the removed split list
  what: shortage.what,
  qty: shortage.qty ?? 1,
  by: shortage.by?.name ?? null,
  /** Who wrote it — they (or the owner) may delete it. */
  byId: shortage.by ? idOf(shortage.by) : null,
  at: shortage.at ?? null,
  resolved: Boolean(shortage.resolvedAt),
  resolution: shortage.resolution ?? null,
  resolvedBy: shortage.resolvedBy?.name ?? null,
  resolvedAt: shortage.resolvedAt ?? null,
});

/**
 * An order on the shortages page («النواقص»): who it is for, where it stands, its GSH and its shortages — never money.
 */
export const toShortageOrder = (order) => ({
  id: idOf(order),
  code: order.code,
  status: order.status,
  customer: customerRef(order.customer),
  batch: batchRef(order.batch),
  itemsCount: order.payment?.itemsCount ?? null,
  openShortages: order.openShortages ?? 0,
  shortages: (order.shortages ?? []).map(toShortage),
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

/**
 * Who did the order's two steps before it is bought, and when (names only — no amounts): the money arrived (the
 * payment reviewer) and the order priced («مسؤول التسعير»). `readyToBuy`: priced, it may enter a GSH.
 */
const toConfirmations = (order) => ({
  paymentCheck: order.payment?.verifiedAt ? { at: order.payment.verifiedAt, by: order.payment.verifiedBy?.name ?? null } : null,
  pricing: order.payment?.pricedAt ? { at: order.payment.pricedAt, by: order.payment.pricedBy?.name ?? null } : null,
  readyToBuy: isReadyToBuy(order),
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
          /** Its bag's tracking numbers (a GSH made when it had one: that one). */
          trackingNumbers: order.batch.trackings?.length
            ? order.batch.trackings.map((entry) => entry.number)
            : order.batch.tracking?.number
              ? [order.batch.tracking.number]
              : [],
          shippingMethod: order.batch.shippingMethod ?? null,
        }
      : null,
    links: [...order.links],
    itemsCount: order.payment?.itemsCount ?? null,
    request: toRequest(order.request),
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
