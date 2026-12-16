import { canSeeReceipt } from '@3allmoda/shared';
import { Activity } from '../models/Activity.js';
import { logger } from '../config/logger.js';
import { canSeeBatchMoney } from '../serializers/batch.serializer.js';

/** Money facts in `details` — hidden from team members without finance access (e.g. sorting). */
const FINANCE_KEYS = ['receivedAmount', 'orderCost', 'orderPriceSar', 'sarRate', 'plans'];
/** What a GSH cost in riyals: for the GSH team and the people who see money (as the GSH itself). */
const BATCH_MONEY_KEYS = ['sar', 'sarBefore'];

/**
 * Records that a team member did something. Never breaks the request it belongs to:
 * the action already happened, so a logging problem is only written to the server log.
 *   await logActivity(req.admin, ACTIVITY.PAYMENT_VERIFIED, { order, details: { receivedAmount } })
 */
const idOf = (value) => value?._id ?? value;

const toRow = (admin, action, { order, customer, ticket, member, batch, details } = {}, at = new Date()) => ({
  actor: admin._id,
  action,
  order: idOf(order),
  customer: idOf(customer),
  ticket: idOf(ticket),
  member: idOf(member),
  batch: idOf(batch),
  details,
  at,
});

export async function logActivity(admin, action, targets = {}) {
  try {
    await Activity.create(toRow(admin, action, targets));
  } catch (err) {
    logger.error({ err, action }, 'Could not record activity');
  }
}

/**
 * The same action on many things at once (e.g. 30 orders moved together) — one row each, one write.
 *   await logActivities(req.admin, ACTIVITY.ORDER_SHIPPED, orders.map((order) => ({ order, customer: order.customer })))
 */
export async function logActivities(admin, action, targetsList = []) {
  if (!targetsList.length) return;
  const at = new Date();
  try {
    await Activity.insertMany(targetsList.map((targets) => toRow(admin, action, targets, at)), { ordered: false });
  } catch (err) {
    logger.error({ err, action, count: targetsList.length }, 'Could not record activity');
  }
}

export const ACTIVITY_POPULATE = [
  { path: 'actor', select: 'name roles' },
  { path: 'order', select: 'code status' },
  { path: 'customer', select: 'name phone' },
  { path: 'ticket', select: 'code' },
  { path: 'member', select: 'name username' },
  { path: 'batch', select: 'number' },
];

const ref = (doc, fields) => (doc ? { id: String(doc._id), ...Object.fromEntries(fields.map((f) => [f, doc[f] ?? null])) } : null);

export const toActivity = (row) => ({
  id: String(row._id),
  action: row.action,
  at: row.at,
  actor: ref(row.actor, ['name', 'roles']),
  order: ref(row.order, ['code', 'status']),
  customer: ref(row.customer, ['name', 'phone']),
  ticket: ref(row.ticket, ['code']),
  member: ref(row.member, ['name', 'username']),
  batch: ref(row.batch, ['number']),
  details: row.details ?? null,
});

/** Same entry, without the amounts `admin` can't see. */
export function toActivityFor(entry, admin) {
  if (!entry.details) return entry;
  // the orders' amounts: for whoever sees money, and whoever prices; a GSH's riyals: as the GSH itself
  const hidden = [...(canSeeReceipt(admin.permissions) ? [] : FINANCE_KEYS), ...(canSeeBatchMoney(admin) ? [] : BATCH_MONEY_KEYS)];
  if (!hidden.length) return entry;
  const details = Object.fromEntries(Object.entries(entry.details).filter(([key]) => !hidden.includes(key)));
  return { ...entry, details: Object.keys(details).length ? details : null };
}

/** Latest activity matching `filter` (e.g. { order: id }). */
export async function recentActivity(filter, limit = 30) {
  const rows = await Activity.find(filter).sort({ at: -1 }).limit(limit).populate(ACTIVITY_POPULATE).lean();
  return rows.map(toActivity);
}
