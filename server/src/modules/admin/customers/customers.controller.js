import { ACTIVITY, generateTemporaryPassword } from '@3allmoda/shared';
import { Customer } from '../../../models/Customer.js';
import { Order } from '../../../models/Order.js';
import { ApiError } from '../../../core/ApiError.js';
import { hashPassword } from '../../../core/password.js';
import { revokeSessions } from '../../../core/session.js';
import { cursorPage, cursorQuery, cursorResponse, searchQuery } from '../../../core/http.js';
import { customerSearchFilter } from '../../../services/search.js';
import { logActivity, recentActivity, toActivityFor } from '../../../services/activity.js';
import { toAdminCustomer } from '../../../serializers/user.serializer.js';
import { toAdminOrderRow } from '../../../serializers/order.serializer.js';
import { ROW_FIELDS } from '../orders/adminOrders.controller.js';

export const customersQuery = cursorQuery.extend({ q: searchQuery });

const notFound = () => ApiError.notFound('العميل ده مش موجود');

/** Newest customers first, `limit` at a time, each with their number of orders and last order date. */
export async function listCustomers(req, res) {
  const { cursor, limit, q } = req.validated.query;
  const page = await cursorPage(Customer, {
    filter: q ? customerSearchFilter(q) : {},
    sortField: 'createdAt',
    cursor,
    limit,
    select: 'name phone isActive lastLoginAt createdAt',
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

  const [orders, activity] = await Promise.all([
    Order.find({ customer: customer._id }).sort({ createdAt: -1 }).limit(200).select(ROW_FIELDS).populate('timeline.by', 'name').lean(),
    recentActivity({ customer: customer._id }, 40),
  ]);

  res.json({
    customer: toAdminCustomer({ ...customer, ordersCount: orders.length, lastOrderAt: orders[0]?.createdAt }),
    orders: orders.map((order) => toAdminOrderRow({ ...order, customer }, req.admin)),
    activity: activity.map((entry) => toActivityFor(entry, req.admin)),
  });
}

/** Enable / disable an account. Disabling signs the customer out everywhere. */
export async function updateCustomer(req, res) {
  const { isActive } = req.validated.body;
  const update = isActive ? { $set: { isActive } } : { $set: { isActive }, $inc: { tokenVersion: 1 } };

  const customer = await Customer.findByIdAndUpdate(req.validated.params.id, update, { returnDocument: 'after' }).lean();
  if (!customer) throw notFound();
  if (!isActive) await revokeSessions('customer', customer._id);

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
  await revokeSessions('customer', customer._id); // signed out everywhere — they sign in with the new password

  await logActivity(req.admin, ACTIVITY.CUSTOMER_PASSWORD_RESET, { customer });
  res.json({ temporaryPassword });
}
