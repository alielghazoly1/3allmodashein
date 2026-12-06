import { z } from 'zod';
import { ORDER_STATUS_LIST, TIME_ZONE, cairoDayKey } from '@3allmoda/shared';
import { Order } from '../../../models/Order.js';
import { Customer } from '../../../models/Customer.js';
import { countByStatus } from '../../../services/counts.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const RANGES = [7, 30, 90, 365];

export const statsQuery = z.object({
  days: z.coerce
    .number()
    .refine((value) => RANGES.includes(value))
    .catch(30),
});

const round2 = (value) => Math.round((value ?? 0) * 100) / 100;

/** ['2026-11-04', …, today] — calendar days in Cairo, oldest first. */
function lastDayKeys(days) {
  const today = new Date(`${cairoDayKey(new Date())}T12:00:00Z`);
  return Array.from({ length: days }, (_, i) =>
    new Date(today.getTime() - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10),
  );
}

/** Money in (EGP) and the orders' prices on SHEIN (SAR) — two currencies, never added together. */
const moneyFields = {
  received: { $sum: '$payment.receivedAmount' },
  priceSar: { $sum: { $ifNull: ['$payment.orderPriceSar', 0] } },
  orders: { $sum: 1 },
  missingPrice: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$payment.orderPriceSar', null] }, null] }, 1, 0] } },
};

const toFinance = (row = {}) => ({
  received: round2(row.received),
  priceSar: round2(row.priceSar),
  orders: row.orders ?? 0,
  missingPrice: row.missingPrice ?? 0,
});

/** Owner dashboard: money in, the orders' prices in riyals, orders per status, daily series. */
export async function overview(req, res) {
  const { days } = req.validated.query;
  const keys = lastDayKeys(days);
  const since = new Date(`${keys[0]}T00:00:00Z`).getTime() - DAY_MS; // generous window, trimmed by day keys below

  const [statuses, [allTime], dailyRows, totalCustomers, newCustomers] = await Promise.all([
    countByStatus(Order, ORDER_STATUS_LIST),
    Order.aggregate([{ $match: { 'payment.verifiedAt': { $ne: null } } }, { $group: { _id: null, ...moneyFields } }]),
    Order.aggregate([
      { $match: { 'payment.verifiedAt': { $gte: new Date(since) } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$payment.verifiedAt', timezone: TIME_ZONE } },
          ...moneyFields,
        },
      },
    ]),
    Customer.estimatedDocumentCount(), // instant (collection metadata) — no scan of every customer
    Customer.countDocuments({ createdAt: { $gte: new Date(Date.now() - days * DAY_MS) } }),
  ]);

  const byDay = new Map(dailyRows.map((row) => [row._id, row]));
  const daily = keys.map((date) => ({ date, ...toFinance(byDay.get(date)) }));
  const period = daily.reduce(
    (sum, day) => ({
      received: sum.received + day.received,
      priceSar: sum.priceSar + day.priceSar,
      orders: sum.orders + day.orders,
      missingPrice: sum.missingPrice + day.missingPrice,
    }),
    { received: 0, priceSar: 0, orders: 0, missingPrice: 0 },
  );

  res.json({
    range: { days, from: keys[0], to: keys.at(-1) },
    counts: statuses.counts,
    totalOrders: statuses.total,
    customers: { total: totalCustomers, new: newCustomers },
    finance: { allTime: toFinance(allTime), period: toFinance(period) },
    daily,
  });
}
