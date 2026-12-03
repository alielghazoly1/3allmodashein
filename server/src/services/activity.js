import { PERMISSIONS } from '@3allmoda/shared';
import { Activity } from '../models/Activity.js';
import { logger } from '../config/logger.js';

/** Money facts in `details` — hidden from team members without finance access (e.g. sorting). */
const FINANCE_KEYS = ['receivedAmount', 'orderCost'];

/**
 * Records that a team member did something. Never breaks the request it belongs to:
 * the action already happened, so a logging problem is only written to the server log.
 *   await logActivity(req.admin, ACTIVITY.PAYMENT_VERIFIED, { order, details: { receivedAmount } })
 */
export async function logActivity(admin, action, { order, customer, ticket, member, details } = {}) {
  try {
    await Activity.create({
      actor: admin._id,
      action,
      order: order?._id ?? order,
      customer: customer?._id ?? customer,
      ticket: ticket?._id ?? ticket,
      member: member?._id ?? member,
      details,
    });
  } catch (err) {
    logger.error({ err, action }, 'Could not record activity');
  }
}

export const ACTIVITY_POPULATE = [
  { path: 'actor', select: 'name roles' },
  { path: 'order', select: 'code status' },
  { path: 'customer', select: 'name phone' },
  { path: 'ticket', select: 'code' },
  { path: 'member', select: 'name username' },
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
  details: row.details ?? null,
});

/** Same entry, without the amounts if `admin` can't see money. */
export function toActivityFor(entry, admin) {
  if (!entry.details || admin.permissions.includes(PERMISSIONS.FINANCE_READ)) return entry;
  const details = Object.fromEntries(Object.entries(entry.details).filter(([key]) => !FINANCE_KEYS.includes(key)));
  return { ...entry, details: Object.keys(details).length ? details : null };
}

/** Latest activity matching `filter` (e.g. { order: id }). */
export async function recentActivity(filter, limit = 30) {
  const rows = await Activity.find(filter).sort({ at: -1 }).limit(limit).populate(ACTIVITY_POPULATE).lean();
  return rows.map(toActivity);
}
