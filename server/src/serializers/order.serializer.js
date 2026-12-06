import { ORDER_STATUS, PERMISSIONS } from '@3allmoda/shared';
import { audioUrl, imageUrl } from '../services/storage.js';

/**
 * Serializers decide exactly which fields leave the server (whitelist).
 * Customers never see internal amounts or staff names; admins without
 * `finance:read` (e.g. the sorting team) never see receipts or money.
 */

const idOf = (value) => (value ? String(value._id ?? value) : null);
const round2 = (value) => Math.round(value * 100) / 100;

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

/* ───────────── customer ───────────── */

export const toCustomerOrderSummary = (order) => ({
  id: idOf(order),
  code: order.code,
  status: order.status,
  linksCount: order.links?.length ?? 0,
  ...requestCounts(order),
  photosCount: order.photos?.length ?? 0,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

export const toCustomerOrder = (order) => ({
  id: idOf(order),
  code: order.code,
  status: order.status,
  links: [...order.links],
  request: toRequest(order.request),
  note: order.note ?? '',
  receipt: toImage(order.receipt),
  photos: (order.photos ?? []).map(toImage),
  rejectionReason: order.status === ORDER_STATUS.REJECTED ? (order.payment?.rejectionReason ?? '') : null,
  timeline: (order.timeline ?? []).map((entry) => ({ status: entry.status, note: entry.note ?? '', at: entry.at })),
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

/* ───────────── admin ───────────── */

const toPayment = (payment = {}) => {
  const { receivedAmount, orderCost } = payment;
  return {
    receivedAmount: receivedAmount ?? null,
    orderCost: orderCost ?? null,
    profit: receivedAmount != null && orderCost != null ? round2(receivedAmount - orderCost) : null,
    verifiedAt: payment.verifiedAt ?? null,
    verifiedBy: payment.verifiedBy?.name ?? null,
  };
};

/** The latest step and who did it (null `by` = the customer, e.g. uploading the receipt). */
const lastStep = (timeline = []) => {
  const entry = timeline.at(-1);
  if (!entry) return null;
  return { status: entry.status, at: entry.at, by: entry.by?.name ?? null };
};

/** Every step done by the team, in order: who verified the payment, who sorted, who shipped… */
const staffSteps = (timeline = []) =>
  timeline.filter((entry) => entry.by).map((entry) => ({ status: entry.status, at: entry.at, by: { id: idOf(entry.by), name: entry.by.name ?? null } }));

export const toAdminOrderRow = (order, admin) => ({
  id: idOf(order),
  code: order.code,
  status: order.status,
  customer: customerRef(order.customer),
  linksCount: order.links?.length ?? 0,
  ...requestCounts(order),
  photosCount: order.photos?.length ?? 0,
  receivedAmount: canSeeFinance(admin) ? (order.payment?.receivedAmount ?? null) : undefined,
  lastStep: lastStep(order.timeline),
  steps: staffSteps(order.timeline),
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

/** Bag links broken down into products — team only (customers keep seeing their own links). */
const toLinkSplits = (order) =>
  (order.linkSplits ?? [])
    .map((split) => ({
      index: order.links.indexOf(split.source),
      source: split.source,
      products: (split.products ?? []).map((product) => ({ link: product.link, qty: product.qty ?? 1, note: product.note ?? '' })),
      by: split.by?.name ?? null,
      at: split.at,
    }))
    .filter((split) => split.index !== -1)
    .sort((a, b) => a.index - b.index);

export const toAdminOrder = (order, admin) => {
  const finance = canSeeFinance(admin);
  return {
    id: idOf(order),
    code: order.code,
    status: order.status,
    customer: customerRef(order.customer),
    links: [...order.links],
    linkSplits: toLinkSplits(order),
    request: toRequest(order.request),
    note: order.note ?? '',
    rejectionReason: order.payment?.rejectionReason ?? null,
    photos: (order.photos ?? []).map((photo) => ({ ...toImage(photo), uploadedBy: photo.uploadedBy?.name ?? null })),
    timeline: (order.timeline ?? []).map((entry) => ({
      status: entry.status,
      note: entry.note ?? '',
      at: entry.at,
      by: entry.by ? { id: idOf(entry.by), name: entry.by.name ?? null } : null,
    })),
    payment: finance ? toPayment(order.payment) : null,
    receipt: finance ? toImage(order.receipt) : null,
    previousReceipts: finance ? (order.previousReceipts ?? []).map(toImage) : [],
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
};
