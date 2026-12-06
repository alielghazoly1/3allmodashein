import { PERMISSIONS } from '@3allmoda/shared';

/**
 * A GSH as the dashboard sees it. Its account (paid / still to pay) only reaches the people who manage GSH or can see
 * money — the tracking and sorting teams see everything else.
 */

const idOf = (value) => (value ? String(value._id ?? value) : null);
const round2 = (value) => Math.round(value * 100) / 100;
const nameOf = (admin) => admin?.name ?? null;
const personRef = (admin) => (admin ? { id: idOf(admin), name: nameOf(admin) } : null);

export const canSeeBatchMoney = (admin) =>
  admin.permissions.includes(PERMISSIONS.BATCHES_MANAGE) || admin.permissions.includes(PERMISSIONS.FINANCE_READ);

const toAmounts = (batch) => {
  const paid = batch.amountPaid ?? null;
  const remaining = batch.amountRemaining ?? null;
  return { paid, remaining, total: paid == null && remaining == null ? null : round2((paid ?? 0) + (remaining ?? 0)) };
};

export const toBatch = (batch, admin) => ({
  id: idOf(batch),
  number: batch.number,
  /** Every SHEIN order number of it (the first is `number`). */
  numbers: batch.numbers?.length ? [...batch.numbers] : [batch.number],
  stage: batch.stage,
  shippingMethod: batch.shippingMethod ?? null,
  note: batch.note ?? '',
  pieces: batch.pieces ?? null,
  ordersCount: batch.ordersCount ?? 0,
  amounts: canSeeBatchMoney(admin) ? toAmounts(batch) : null,
  tracking: batch.tracking?.number
    ? { number: batch.tracking.number, note: batch.tracking.note ?? '', at: batch.tracking.at ?? null, by: nameOf(batch.tracking.by) }
    : null,
  createdBy: personRef(batch.createdBy),
  updatedBy: personRef(batch.updatedBy),
  saudiAt: batch.saudiAt ?? null,
  saudiBy: nameOf(batch.saudiBy),
  arrivedAt: batch.arrivedAt ?? null,
  arrivedBy: nameOf(batch.arrivedBy),
  createdAt: batch.createdAt,
  updatedAt: batch.updatedAt,
});
