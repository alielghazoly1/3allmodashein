import { PERMISSIONS, purchasesTotalSar } from '@3allmoda/shared';

/**
 * A GSH as the dashboard sees it. What it cost — each SHEIN number's riyals, the gift card it was paid with (its last
 * 4 only: the whole number is read through revealCards, and logged) and the paid total — only reaches the people who
 * manage GSH or can see money; the tracking and sorting teams see everything else.
 */

const idOf = (value) => (value ? String(value._id ?? value) : null);
const nameOf = (admin) => admin?.name ?? null;
const personRef = (admin) => (admin ? { id: idOf(admin), name: nameOf(admin) } : null);

export const canSeeBatchMoney = (admin) =>
  admin.permissions.includes(PERMISSIONS.BATCHES_MANAGE) || admin.permissions.includes(PERMISSIONS.FINANCE_READ);

/** Its SHEIN numbers, each with its riyals and card (a GSH made before them: its numbers alone). */
const purchasesOf = (batch) =>
  batch.purchases?.length ? batch.purchases : (batch.numbers?.length ? batch.numbers : [batch.number]).map((number) => ({ number }));

const toPurchase = (row, money) => ({
  id: row._id ? String(row._id) : null,
  number: row.number,
  ...(money && { amountSar: row.amountSar ?? null, card: row.cardHint ? { hint: row.cardHint } : null }),
});

const toTracking = (entry) => ({
  id: entry._id ? String(entry._id) : null,
  number: entry.number,
  note: entry.note ?? '',
  at: entry.at ?? null,
  by: nameOf(entry.by),
  editedAt: entry.editedAt ?? null,
  editedBy: nameOf(entry.editedBy),
});

/** Its tracking numbers, oldest first (a GSH made when it had one: that one). */
const trackingsOf = (batch) => (batch.trackings?.length ? batch.trackings : batch.tracking?.number ? [batch.tracking] : []);

/**
 *   totals — { orders, pieces } counted from its orders (services: batchTotals) — pieces are their products, from the
 *            pricing; without it the saved count of orders is used and the pieces are unknown.
 */
export const toBatch = (batch, admin, totals = null) => {
  const money = canSeeBatchMoney(admin);
  const purchases = purchasesOf(batch);
  return {
    id: idOf(batch),
    number: batch.number,
    /** Every SHEIN order number of it (the first is `number`). */
    numbers: purchases.map((row) => row.number),
    purchases: purchases.map((row) => toPurchase(row, money)),
    /** What it cost in riyals: the sum of its numbers' amounts (null: not for this member, or none written). */
    totalSar: money ? purchasesTotalSar(purchases) : null,
    stage: batch.stage,
    shippingMethod: batch.shippingMethod ?? null,
    note: batch.note ?? '',
    pieces: totals ? totals.pieces : null,
    ordersCount: totals ? totals.orders : (batch.ordersCount ?? 0),
    trackings: trackingsOf(batch).map(toTracking),
    /** Its details' version — sent back with the form (a save from an older one is refused). */
    rev: batch.rev ?? 0,
    createdBy: personRef(batch.createdBy),
    updatedBy: personRef(batch.updatedBy),
    saudiAt: batch.saudiAt ?? null,
    saudiBy: nameOf(batch.saudiBy),
    arrivedAt: batch.arrivedAt ?? null,
    arrivedBy: nameOf(batch.arrivedBy),
    createdAt: batch.createdAt,
    updatedAt: batch.updatedAt,
  };
};
