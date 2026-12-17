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
  requestText,
  textWithoutLinks,
} from '@3allmoda/shared';
import { attachmentId, latestEdit } from '../modules/orders/requestVersion.js';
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

const toRequestImage = (image) => ({ id: attachmentId(image), ...toImage(image) });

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
    images: attachments.filter((item) => item.kind === 'image').map(toRequestImage),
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

/** «طلبك اتعدّل من فريقنا»: when the team last changed their request (null: never, undone, or changed by them since). */
const teamEditedAt = (order) => {
  const last = (order.edits ?? []).findLast((edit) => !edit.revertedAt);
  return last && !(order.requestEditedAt > last.at) ? last.at : null;
};

export const toCustomerOrder = (order) => ({
  id: idOf(order),
  code: order.code,
  status: customerStatus(order.status),
  /** What they can still change: the request until the payment is confirmed, the address until it reaches the warehouse. */
  editable: { request: canCustomerEditRequest(order.status), address: canCustomerEditAddress(order.status) },
  links: [...order.links],
  request: toRequest(order.request),
  requestRev: order.requestRev ?? 0,
  teamEditedAt: teamEditedAt(order),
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

/** Ready for the courier, with it, or delivered. */
const ON_SHIPPING_DESK = new Set([ORDER_STATUS.SORTED, ORDER_STATUS.SHIPPING, ORDER_STATUS.DELIVERED]);

/**
 * What the courier collects — for the shipping team, once the order is ready to ship: its total, the deposit paid and
 * the rest in pounds (never the riyal price nor the rate). `total` / `remaining` null: the order was never priced.
 */
const toCollect = (order, admin) => {
  if (!admin.permissions.includes(PERMISSIONS.SHIPPING_MANAGE) || !ON_SHIPPING_DESK.has(order.status)) return null;
  const balance = orderBalance(order.payment);
  return { paid: balance?.paid ?? order.payment?.receivedAmount ?? null, total: balance?.total ?? null, remaining: balance?.remaining ?? null };
};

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
  collect: toCollect(order, admin),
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

/** The customer's photos as the sorting desk shows them: which were found, by whom. */
const toDeskPhotos = (order) => {
  const found = new Map((order.found ?? []).map((entry) => [entry.photo, entry]));
  return (order.request?.attachments ?? [])
    .filter((item) => item.kind === 'image')
    .map((image) => {
      const mark = found.get(attachmentId(image));
      return { ...toRequestImage(image), found: mark ? { by: mark.by?.name ?? null, at: mark.at } : null };
    });
};

/** An order on the sorting desk: its photos first, then what the customer asked for — never money, nor the pricing. */
export const toSortingOrder = (order) => {
  const request = toRequest(order.request);
  const photos = toDeskPhotos(order);
  return {
    id: idOf(order),
    code: order.code,
    status: order.status,
    customer: { name: order.customer?.name ?? null },
    batch: batchRef(order.batch),
    photos,
    foundCount: photos.filter((photo) => photo.found).length,
    text: request?.text ?? order.note ?? '',
    voice: request?.voice ?? null,
    links: [...(order.links ?? [])],
    openShortages: order.openShortages ?? 0,
    createdAt: order.createdAt,
  };
};

/** One edit by the team — only what it changed: links and photos taken out or added, and the words if they changed. */
const toTeamEdit = (edit, order) => {
  const { before, after } = edit;
  const imagesOf = (request) => (request?.attachments ?? []).filter((item) => item.kind === 'image');
  const without = (list, other, key) => {
    const keys = new Set(other.map(key));
    return list.filter((item) => !keys.has(key(item)));
  };
  const [was, now] = [imagesOf(before.request), imagesOf(after.request)];
  const [from, to] = [textWithoutLinks(requestText(before)), textWithoutLinks(requestText(after))];
  const byLink = (link) => link;
  const byPhoto = (image) => image.publicId;
  return {
    id: idOf(edit),
    by: edit.by?.name ?? null,
    at: edit.at,
    reason: edit.reason ?? null,
    links: { removed: without(before.links ?? [], after.links ?? [], byLink), added: without(after.links ?? [], before.links ?? [], byLink) },
    text: from === to ? null : { from, to },
    images: { removed: without(was, now, byPhoto).map(toRequestImage), added: without(now, was, byPhoto).map(toRequestImage) },
    reverted: edit.revertedAt ? { at: edit.revertedAt, by: edit.revertedBy?.name ?? null } : null,
    /** The latest one, nothing changed after it: it can be undone. */
    canRevert: latestEdit(order)?._id === edit._id,
  };
};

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
    /** Its version: an edit is saved only over the one its form opened from. */
    requestRev: order.requestRev ?? 0,
    /** Waiting to be sorted: its photos as the sorting desk marks them. */
    sorting: order.status === ORDER_STATUS.IN_WAREHOUSE ? { photos: toDeskPhotos(order) } : null,
    edits: (order.edits ?? []).map((edit) => toTeamEdit(edit, order)).reverse(), // newest first
    note: order.note ?? '',
    shortages: (order.shortages ?? []).map(toShortage),
    openShortages: order.openShortages ?? 0,
    /** The customer changed their request / address after sending it (null: never). */
    requestEditedAt: order.requestEditedAt ?? null,
    addressEditedAt: order.addressEditedAt ?? null,
    waybill: toWaybill(order.shipment?.waybill),
    shipment: toShipmentInfo(order.shipment),
    collect: toCollect(order, admin),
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
