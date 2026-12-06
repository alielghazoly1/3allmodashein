import mongoose from 'mongoose';
import { z } from 'zod';
import {
  ACTIVITY,
  PERMISSIONS as P,
  PRESENCE,
  TIME_ZONE,
  TRAFFIC_CHANNELS,
  UNKNOWN_CHANNEL,
  cairoDayKey,
  cairoStartOfDay,
  generateTemporaryPassword,
} from '@3allmoda/shared';
import { Customer } from '../../../models/Customer.js';
import { Order } from '../../../models/Order.js';
import { Session } from '../../../models/Session.js';
import { SupportTicket } from '../../../models/SupportTicket.js';
import { Visit } from '../../../models/Visit.js';
import { ApiError } from '../../../core/ApiError.js';
import { hashPassword } from '../../../core/password.js';
import { SESSION_LIMITS, revokeSessions } from '../../../core/session.js';
import { cursorPage, cursorQuery, cursorResponse, searchQuery } from '../../../core/http.js';
import { customerSearchFilter } from '../../../services/search.js';
import { forceOffline } from '../../../services/presence.js';
import { logActivity, recentActivity, toActivityFor } from '../../../services/activity.js';
import { toAdminCustomer } from '../../../serializers/user.serializer.js';
import { toAdminOrderRow } from '../../../serializers/order.serializer.js';
import { waitingSince } from '../../../serializers/support.serializer.js';
import { toAdminCustomerDevice, toAdminSource, toAdminVisit } from '../../../serializers/tracking.serializer.js';
import { ROW_FIELDS } from '../orders/adminOrders.controller.js';

const SOURCE_FILTERS = [...TRAFFIC_CHANNELS, UNKNOWN_CHANNEL];

export const customersQuery = cursorQuery.extend({
  q: searchQuery,
  /** ?online=1 — only customers on the site right now */
  online: z.enum(['1']).optional().catch(undefined),
  /** ?source=instagram — where they first came from ('unknown' = signed up before tracking) */
  source: z.enum(SOURCE_FILTERS).optional().catch(undefined),
});

const notFound = () => ApiError.notFound('العميل ده مش موجود');
const objectId = (id) => new mongoose.Types.ObjectId(id);

/** Customers stored without a source match `null` (the index keeps missing values as null — no full scan). */
const sourceFilter = (source) => ({ 'acquisition.channel': source === UNKNOWN_CHANNEL ? null : source });

function customersFilter({ q, online, source }) {
  const filters = [
    q && customerSearchFilter(q),
    online && { onlineUntil: { $gt: new Date() } },
    source && sourceFilter(source),
  ].filter(Boolean);
  if (filters.length <= 1) return filters[0] ?? {};
  return { $and: filters };
}

/** Newest customers first, `limit` at a time, each with their number of orders and last order date. */
export async function listCustomers(req, res) {
  const { cursor, limit } = req.validated.query;
  const page = await cursorPage(Customer, {
    filter: customersFilter(req.validated.query),
    sortField: 'createdAt',
    cursor,
    limit,
    select: 'name phone isActive lastLoginAt createdAt acquisition.channel acquisition.label visits lastSeenAt onlineUntil country',
  });

  // orders of this page's customers only (20 at a time), through the { customer, createdAt } index
  const stats = await Order.aggregate([
    { $match: { customer: { $in: page.rows.map((customer) => customer._id) } } },
    { $group: { _id: '$customer', ordersCount: { $sum: 1 }, lastOrderAt: { $max: '$createdAt' } } },
  ]);
  const byCustomer = new Map(stats.map((row) => [String(row._id), row]));

  const items = page.rows.map((customer) => toAdminCustomer({ ...customer, ...byCustomer.get(String(customer._id)), _id: customer._id }));
  res.json(cursorResponse(items, page));
}

export async function getCustomer(req, res) {
  const customer = await Customer.findById(req.validated.params.id).lean();
  if (!customer) throw notFound();

  const [orders, activity, devices] = await Promise.all([
    Order.find({ customer: customer._id })
      .sort({ createdAt: -1 })
      .limit(200)
      .select(ROW_FIELDS)
      .populate([
        { path: 'timeline.by', select: 'name' },
        { path: 'batch', select: 'number stage' },
      ])
      .lean(),
    recentActivity({ customer: customer._id }, 40),
    Session.countDocuments({ user: customer._id, kind: 'customer', expiresAt: { $gt: new Date() } }),
  ]);

  res.json({
    customer: toAdminCustomer({ ...customer, ordersCount: orders.length, lastOrderAt: orders[0]?.createdAt }),
    orders: orders.map((order) => toAdminOrderRow({ ...order, customer }, req.admin)),
    activity: activity.map((entry) => toActivityFor(entry, req.admin)),
    devices, // signed in on how many devices («أجهزته», whose details load when it is opened)
  });
}

/** Enable / disable an account. Disabling signs the customer out everywhere. */
export async function updateCustomer(req, res) {
  const { isActive } = req.validated.body;
  const update = isActive ? { $set: { isActive } } : { $set: { isActive }, $inc: { tokenVersion: 1 } };

  const customer = await Customer.findByIdAndUpdate(req.validated.params.id, update, { returnDocument: 'after' }).lean();
  if (!customer) throw notFound();
  if (!isActive) await Promise.all([revokeSessions('customer', customer._id), forceOffline(customer._id)]);

  await logActivity(req.admin, isActive ? ACTIVITY.CUSTOMER_ENABLED : ACTIVITY.CUSTOMER_DISABLED, { customer });
  res.json({ customer: toAdminCustomer(customer) });
}

/** Generates a one-time temporary password the team can send on WhatsApp. */
export async function resetCustomerPassword(req, res) {
  const temporaryPassword = generateTemporaryPassword();

  const customer = await Customer.findByIdAndUpdate(req.validated.params.id, {
    $set: { passwordHash: await hashPassword(temporaryPassword), failedLoginAttempts: 0 },
    $unset: { lockUntil: 1 },
    $inc: { tokenVersion: 1 },
  }).lean();
  if (!customer) throw notFound();
  // signed out everywhere — they sign in with the new password
  await Promise.all([revokeSessions('customer', customer._id), forceOffline(customer._id)]);

  await logActivity(req.admin, ACTIVITY.CUSTOMER_PASSWORD_RESET, { customer });
  res.json({ temporaryPassword });
}

/* ───────────── tracking: where customers come from, who is online, visits (services/presence.js) ───────────── */

/**
 * Header of the customers page: how many are online now and how many came from each channel.
 * Every number is an index count (no customer document is read), so it stays fast with hundreds of thousands.
 */
export async function customersSummary(_req, res) {
  const [total, online, ...counts] = await Promise.all([
    Customer.estimatedDocumentCount(),
    Customer.countDocuments({ onlineUntil: { $gt: new Date() } }),
    ...SOURCE_FILTERS.map((source) => Customer.countDocuments(sourceFilter(source))),
  ]);
  const sources = Object.fromEntries(SOURCE_FILTERS.map((source, index) => [source, counts[index]]).filter(([, count]) => count > 0));
  res.json({ total, online, sources });
}

/**
 * The customer's support conversations, for the badge of «رسائل الدعم»: how many there are, and since when each one
 * still waiting for the team's reply has been waiting (oldest first). Only each conversation's state is read.
 */
async function supportWaiting(customerId) {
  const conversations = await SupportTicket.find({ customer: customerId }).limit(500).select('status waitingSince lastMessageAt').lean();
  const waiting = conversations.map(waitingSince).filter(Boolean).sort((a, b) => a - b);
  return { total: conversations.length, waitingSince: waiting };
}

/**
 * Polled by an open customer page — small indexed reads. The page reloads the heavier insights and visits only when
 * this changes (a new visit, online ↔ offline, a device opening or leaving the site), and its conversations when one
 * starts or stops waiting — so a new message shows on «رسائل الدعم» within seconds.
 */
export async function customerPresence(req, res) {
  const { id } = req.validated.params;
  const now = new Date();
  const [customer, activeDevices, support] = await Promise.all([
    Customer.findById(id).select('onlineUntil lastSeenAt visits').lean(),
    Session.countDocuments({ user: id, kind: 'customer', onlineUntil: { $gt: now } }),
    req.admin.permissions.includes(P.SUPPORT_MANAGE) ? supportWaiting(id) : null,
  ]);
  if (!customer) throw notFound();
  res.json({
    online: customer.onlineUntil?.getTime() > now.getTime(),
    onlineUntil: customer.onlineUntil ?? null,
    lastSeenAt: customer.lastSeenAt ?? null,
    visits: customer.visits ?? 0,
    activeDevices,
    support, // null without the support permission
  });
}

const topHour = (hours) => {
  const best = hours.reduce((top, row) => (row.count > (top?.count ?? 0) ? row : top), null);
  return best && best.count >= 2 ? best.key : null; // one visit doesn't make a habit
};

/** Everything about how the customer uses the site: source, devices, visits per day / hour / channel. */
export async function customerInsights(req, res) {
  const id = objectId(req.validated.params.id);
  const customer = await Customer.findById(id).select('acquisition visits lastSeenAt onlineUntil').lean();
  if (!customer) throw notFound();

  const now = Date.now();
  const month = cairoStartOfDay(29, now);
  const [sessions, [visits]] = await Promise.all([
    Session.find({ kind: 'customer', user: id, expiresAt: { $gt: new Date(now) } })
      .sort({ lastSeenAt: -1 })
      .limit(SESSION_LIMITS.maxPerAccount)
      .lean(),
    // one pass over this customer's visits (index { customer, startedAt }) — at most PRESENCE.historyDays of them
    Visit.aggregate([
      { $match: { customer: id } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                count: { $sum: 1 },
                firstAt: { $min: '$startedAt' },
                lastAt: { $max: '$startedAt' },
                activeMs: { $sum: { $subtract: ['$lastActiveAt', '$startedAt'] } },
              },
            },
          ],
          daily: [
            { $match: { startedAt: { $gte: month } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$startedAt', timezone: TIME_ZONE } }, count: { $sum: 1 } } },
          ],
          hours: [{ $group: { _id: { $hour: { date: '$startedAt', timezone: TIME_ZONE } }, count: { $sum: 1 } } }],
          channels: [{ $group: { _id: '$channel', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }],
        },
      },
    ]),
  ]);

  const totals = visits.totals[0];
  const daily = visits.daily.map((row) => ({ key: row._id, count: row.count })).sort((a, b) => a.key.localeCompare(b.key));
  const hours = visits.hours.map((row) => ({ key: row._id, count: row.count })).sort((a, b) => a.key - b.key);
  const weekStart = cairoDayKey(cairoStartOfDay(6, now));
  const devices = sessions
    .map((session) => toAdminCustomerDevice(session, now))
    .sort((a, b) => Number(b.online) - Number(a.online) || new Date(b.lastActiveAt) - new Date(a.lastActiveAt));

  res.json({
    presence: {
      online: customer.onlineUntil?.getTime() > now,
      onlineUntil: customer.onlineUntil ?? null,
      lastSeenAt: customer.lastSeenAt ?? null,
    },
    acquisition: toAdminSource(customer.acquisition),
    stats: {
      visits: customer.visits ?? 0,
      last7Days: daily.filter((row) => row.key >= weekStart).reduce((sum, row) => sum + row.count, 0),
      last30Days: daily.reduce((sum, row) => sum + row.count, 0),
      firstVisitAt: totals?.firstAt ?? null,
      lastVisitAt: totals?.lastAt ?? null,
      avgVisitSec: totals ? Math.round(totals.activeMs / totals.count / 1000) : 0,
      totalActiveSec: totals ? Math.round(totals.activeMs / 1000) : 0,
      peakHour: topHour(hours),
      historyDays: PRESENCE.historyDays,
    },
    daily,
    hours,
    channels: visits.channels.map((row) => ({ channel: row._id, count: row.count })),
    devices,
  });
}

/** The customer's visits, newest first (infinite scroll). A visit is «live» while its device is online. */
export async function customerVisits(req, res) {
  const id = objectId(req.validated.params.id);
  const { cursor, limit } = req.validated.query;
  const [page, online] = await Promise.all([
    cursorPage(Visit, { filter: { customer: id }, sortField: 'startedAt', cursor, limit }),
    Session.find({ kind: 'customer', user: id, onlineUntil: { $gt: new Date() } }).select('visit').lean(),
  ]);
  const live = new Set(online.filter((session) => session.visit).map((session) => String(session.visit)));
  res.json(cursorResponse(page.rows.map((visit) => toAdminVisit(visit, live)), page));
}
