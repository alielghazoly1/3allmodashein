import { beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { Order } from '../src/models/Order.js';
import { Admin } from '../src/models/Admin.js';
import { runMigrations } from '../src/migrations/index.js';
import pricedStage from '../src/migrations/2026-12-17-priced-stage.js';
import gshPurchases from '../src/migrations/2026-12-17-gsh-purchases.js';
import resolvedShortages from '../src/migrations/2026-12-17-resolved-shortages.js';
import { Batch } from '../src/models/Batch.js';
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

    expect(await runMigrations()).toEqual(['2026-12-17-priced-stage', '2026-12-17-gsh-purchases', '2026-12-17-resolved-shortages']);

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

  it('a GSH of before gets a row for each SHEIN number and its one tracking number as the first of a list — nothing lost', async () => {
    const [, id] = await paidOrders(2);
    const buyer = await adminClient(['purchasing'], 'abdelrahman', 'Abdelrahman Buyer');
    const tracker = await adminClient(['tracking'], 'mohamed', 'Mohamed Tracking');
    const mohamed = await Admin.findOne({ username: 'mohamed' }).lean();
    const { batch } = (await orderInGsh(buyer, [id])).body;
    const at = new Date('2026-12-10T10:00:00Z');
    // as the code of before left it: numbers only, one tracking number, an account in pounds, no version
    await Batch.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(batch.id) },
      {
        $set: { numbers: [batch.number, 'GSH9999999'], tracking: { number: 'OLD-TRK-1', note: 'بحري', by: mohamed._id, at }, amountPaid: 500, pieces: 7 },
        $unset: { purchases: 1, trackings: 1, rev: 1 },
      },
    );

    expect(await gshPurchases.up()).toEqual({ batches: 1 });
    const saved = await Batch.collection.findOne({ _id: new mongoose.Types.ObjectId(batch.id) });
    expect(saved.purchases.map((row) => [row.number, row._id instanceof mongoose.Types.ObjectId])).toEqual([
      [batch.number, true],
      ['GSH9999999', true],
    ]);
    expect(saved.trackings).toEqual([{ _id: expect.any(mongoose.Types.ObjectId), number: 'OLD-TRK-1', note: 'بحري', by: mohamed._id, at }]);
    expect(saved).not.toHaveProperty('tracking');
    expect(saved).toMatchObject({ amountPaid: 500, pieces: 7 }); // left in the database, no longer read

    // the dashboard reads it as any GSH: the tracking number with who added it, its version 0, its pieces counted
    const read = (await buyer.get(`/api/admin/batches/${batch.id}`)).body.batch;
    expect(read).toMatchObject({ numbers: [batch.number, 'GSH9999999'], trackings: [{ number: 'OLD-TRK-1', by: 'Mohamed Tracking' }], rev: 0, pieces: 3 });
    expect(read.purchases.map((row) => row.amountSar)).toEqual([null, null]);
    expect((await buyer.get('/api/admin/batches?q=OLD-TRK')).body.items).toHaveLength(1);
    const edited = await buyer.put(`/api/admin/batches/${batch.id}`).send({
      purchases: read.purchases.map((row, index) => ({ id: row.id, number: row.number, amountSar: 10 * (index + 1) })),
      rev: 0,
    });
    expect(edited.body.batch).toMatchObject({ totalSar: 30, rev: 1 });
    expect((await tracker.delete(`/api/admin/batches/${batch.id}/trackings/${read.trackings[0].id}`)).status).toBe(200);

    expect(await gshPurchases.up()).toEqual({ batches: 0 }); // again: nothing more to change
  });

  it('orders of before get their count of settled shortages — the shortages page lists them', async () => {
    const [, id] = await paidOrders(2);
    const at = new Date();
    const shortage = (what, resolved) => ({
      _id: new mongoose.Types.ObjectId(),
      what,
      qty: 1,
      at,
      ...(resolved && { resolvedAt: at, resolution: 'اتحل' }),
    });
    await Order.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { $set: { shortages: [shortage('فستان', true), shortage('شنطة', true), shortage('حزام', false)], openShortages: 1 }, $unset: { resolvedShortages: 1 } },
    );

    expect(await resolvedShortages.up()).toEqual({ orders: 1 });
    expect(await Order.collection.findOne({ _id: new mongoose.Types.ObjectId(id) })).toMatchObject({ openShortages: 1, resolvedShortages: 2 });
    expect(await resolvedShortages.up()).toEqual({ orders: 0 }); // again: nothing more to change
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
