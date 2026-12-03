import { z } from 'zod';
import { PERMISSIONS as P } from '@3allmoda/shared';
import { Customer } from '../../../models/Customer.js';
import { Order } from '../../../models/Order.js';
import { SupportTicket } from '../../../models/SupportTicket.js';
import { customerSearchFilter, orderSearchFilter } from '../../../services/search.js';
import { toAdminCustomer } from '../../../serializers/user.serializer.js';
import { toAdminOrderRow } from '../../../serializers/order.serializer.js';
import { toAdminTicketRow } from '../../../serializers/support.serializer.js';
import { normalizeTicketCode } from '../../support/support.service.js';
import { LIST_PROJECTION } from '../../support/support.controller.js';
import { ROW_FIELDS, ROW_POPULATE } from '../orders/adminOrders.controller.js';

export const globalSearchQuery = z.object({ q: z.string().trim().min(2).max(60).catch('') });

/**
 * One search box for the whole team: a phone number, a name, an order code (3M-…)
 * or a support code (S-…) → the customer, their orders and conversations.
 * Made for "a customer is calling right now".
 */
export async function globalSearch(req, res) {
  const { q } = req.validated.query;
  if (!q) return res.json({ customers: [], orders: [], tickets: [] });

  const ticketCode = normalizeTicketCode(q);
  const canSupport = req.admin.permissions.includes(P.SUPPORT_MANAGE);

  const [customers, orders] = await Promise.all([
    ticketCode
      ? []
      : Customer.aggregate([
          { $match: customerSearchFilter(q) },
          { $sort: { createdAt: -1 } },
          { $limit: 6 },
          { $lookup: { from: 'orders', localField: '_id', foreignField: 'customer', pipeline: [{ $project: { createdAt: 1 } }], as: 'orders' } },
          {
            $project: {
              name: 1,
              phone: 1,
              isActive: 1,
              createdAt: 1,
              lastLoginAt: 1,
              ordersCount: { $size: '$orders' },
              lastOrderAt: { $max: '$orders.createdAt' },
            },
          },
        ]),
    ticketCode
      ? []
      : Order.find(await orderSearchFilter(q)).sort({ createdAt: -1 }).limit(8).select(ROW_FIELDS).populate(ROW_POPULATE).lean(),
  ]);

  let tickets = [];
  if (canSupport) {
    const filter = ticketCode ? { code: ticketCode } : { customer: { $in: customers.map((c) => c._id) } };
    tickets = await SupportTicket.find(filter)
      .sort({ lastMessageAt: -1 })
      .limit(5)
      .select(LIST_PROJECTION)
      .populate([
        { path: 'customer', select: 'name phone' },
        { path: 'order', select: 'code status' },
      ])
      .lean();
  }

  res.json({
    customers: customers.map(toAdminCustomer),
    orders: orders.map((order) => toAdminOrderRow(order, req.admin)),
    tickets: tickets.map(toAdminTicketRow),
  });
}
