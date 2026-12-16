import { beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { Order } from '../src/models/Order.js';
import { Admin } from '../src/models/Admin.js';
import { runMigrations } from '../src/migrations/index.js';
import pricedStage from '../src/migrations/2026-12-17-priced-stage.js';
import { adminClient, client, createOrder, orderInGsh, registerCustomer } from './helpers.js';

const records = () => mongoose.connection.db.collection('migrations');

/** `count` orders of one customer, their payment confirmed. → ids */
async function paidOrders(count) {
  const customer = client();
  await registerCustomer(customer);
  const accountant = await adminClient(['accountant'], 'mariam', 'Mariam Accountant');
  const ids = [];
  for (let i = 0; i < count; i += 1) {
    const { order } = (await createOrder(customer)).body;
    if (i > 0) await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1000 });
    ids.push(order.id);
  }
  return ids;
}

/** How the old code left a priced order: the numbers written, the status untouched. */
const pricedTheOldWay = (id, payment) =>
  Order.updateOne({ _id: id }, { $set: Object.fromEntries(Object.entries(payment).map(([key, value]) => [`payment.${key}`, value])) });

beforeEach(async () => {
  await records().deleteMany({});
});

describe('data changes a new version needs (migrations)', () => {
  it('moves the orders priced while still «تم التحقق من الدفع» to «في انتظار الطلب من شي إن» — and only them, once', async () => {
    const [pending, priced, half, alreadyOrdered] = await paidOrders(4);
    await adminClient(['splitter'], 'salma', 'Salma Pricing');
    const salma = await Admin.findOne({ username: 'salma' }).lean();
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000);
    const full = { orderPriceSar: 100, sarRate: 13, itemsCount: 3, pricedBy: salma._id, pricedAt: twoDaysAgo };

    await pricedTheOldWay(pending, full); // its payment not confirmed yet: it waits for that
    await pricedTheOldWay(priced, full);
    await pricedTheOldWay(half, { orderPriceSar: 100, sarRate: 13 }); // no products count: still waits for its pricing
    const buyer = await adminClient(['purchasing'], 'abdelrahman');
    expect((await orderInGsh(buyer, [alreadyOrdered])).status).toBe(201);

    expect(await runMigrations()).toEqual(['2026-12-17-priced-stage']);

    const after = Object.fromEntries((await Order.find().select('status timeline payment').lean()).map((order) => [String(order._id), order]));
    expect(after[pending].status).toBe('pending');
    expect(after[half].status).toBe('payment_verified');
    expect(after[alreadyOrdered].status).toBe('ordered');
    expect(after[priced].status).toBe('priced');
    // its «التسعير» step: written for whoever priced it, never before its payment was confirmed
    const step = after[priced].timeline.at(-1);
    expect(step).toMatchObject({ status: 'priced', by: salma._id });
    expect(step.at.getTime()).toBe(Math.max(twoDaysAgo.getTime(), after[priced].payment.verifiedAt.getTime()));
    expect(after[priced].timeline.filter((entry) => entry.status === 'priced')).toHaveLength(1);
    expect(after[alreadyOrdered].timeline.some((entry) => entry.status === 'priced')).toBe(true); // priced through the API

    // recorded: never runs again, and running it by hand changes nothing more
    expect(await records().findOne({ _id: '2026-12-17-priced-stage' })).toMatchObject({ doneAt: expect.any(Date), result: { orders: 1 } });
    expect(await runMigrations()).toEqual([]);
    expect(await pricedStage.up()).toEqual({ orders: 0 });
    expect((await Order.findById(priced).lean()).timeline.filter((entry) => entry.status === 'priced')).toHaveLength(1);
  });

  it('two servers starting together: one of them runs it', async () => {
    let runs = 0;
    const slow = {
      id: 'test-slow',
      async up() {
        runs += 1;
        await new Promise((resolve) => setTimeout(resolve, 50));
        return { ok: true };
      },
    };
    const ran = await Promise.all([runMigrations({ migrations: [slow] }), runMigrations({ migrations: [slow] }), runMigrations({ migrations: [slow] })]);
    expect(runs).toBe(1);
    expect(ran.flat()).toEqual(['test-slow']);
  });

  it('a failed run is tried again at the next start; a run that died half-way is taken over after a while', async () => {
    let attempts = 0;
    const flaky = {
      id: 'test-flaky',
      async up() {
        attempts += 1;
        if (attempts === 1) throw new Error('network');
        return null;
      },
    };
    expect(await runMigrations({ migrations: [flaky] })).toEqual([]);
    expect(await records().findOne({ _id: 'test-flaky' })).toBeNull();
    expect(await runMigrations({ migrations: [flaky] })).toEqual(['test-flaky']);
    expect(attempts).toBe(2);

    let ranStale = 0;
    const stale = { id: 'test-stale', up: async () => (ranStale += 1) };
    await records().insertOne({ _id: 'test-stale', startedAt: new Date() }); // another instance is on it right now
    expect(await runMigrations({ migrations: [stale] })).toEqual([]);
    await records().updateOne({ _id: 'test-stale' }, { $set: { startedAt: new Date(Date.now() - 11 * 60_000) } }); // it died
    expect(await runMigrations({ migrations: [stale] })).toEqual(['test-stale']);
    expect(ranStale).toBe(1);
  });
});
