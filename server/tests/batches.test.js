import { describe, expect, it } from 'vitest';
import { Order } from '../src/models/Order.js';
import { adminClient, client, createOrder, newGshNumber, orderInGsh, registerCustomer, splitOrders } from './helpers.js';

/** `count` orders of one customer; the first `paid` of them with their payment confirmed. */
async function paidOrders(count, paid = count, phone = '01012345678') {
  const customer = client();
  await registerCustomer(customer, { phone });
  const accountant = await adminClient(['accountant'], `acc-${phone}`, 'Mariam Accountant');
  const orders = [];
  for (let i = 0; i < count; i += 1) {
    const { order } = (await createOrder(customer)).body;
    if (i < paid) await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1000 });
    orders.push(order);
  }
  return { customer, orders, ids: orders.map((order) => order.id) };
}

describe('GSH — paid orders bought on SHEIN together, then one bag', () => {
  it('the GSH team groups paid orders under the SHEIN order number — with who made it, its account, land or sea', async () => {
    const { customer, orders, ids } = await paidOrders(3, 2);
    const buyer = await adminClient(['purchasing'], 'abdelrahman', 'Abdelrahman Buyer');
    const tracker = await adminClient(['tracking'], 'mohamed', 'Mohamed Tracking');

    // an order still waiting for its payment check can't be bought
    const notReady = await buyer.post('/api/admin/batches').send({ numbers: ['GSH5Y8K20000ABC'], orderIds: ids });
    expect(notReady.status).toBe(409);
    expect(notReady.body.message).toContain(orders[2].code);
    expect(await Order.countDocuments({ status: 'ordered' })).toBe(0);

    // paid but not split and priced yet: no GSH before «مسؤول التقسيم» readies it
    const notSplit = await buyer.post('/api/admin/batches').send({ numbers: ['GSH5Y8K20000ABC'], orderIds: ids.slice(0, 2) });
    expect(notSplit.status).toBe(409);
    expect(notSplit.body.code).toBe('ORDERS_NOT_SPLIT');
    expect(notSplit.body.message).toContain(orders[0].code);
    await splitOrders(ids.slice(0, 2));

    const made = await buyer.post('/api/admin/batches').send({
      numbers: [' gsh5y8k20000abc ', '', 'gsh7777777 gsh5y8k20000abc'], // SHEIN split the purchase: two numbers (each once)
      orderIds: ids.slice(0, 2),
      shippingMethod: 'sea',
      pieces: '١٢',
      amountPaid: '1,500',
      amountRemaining: 500,
      note: 'باج كبيرة — فيها فساتين وشنط',
    });
    expect(made.status).toBe(201);
    const { batch } = made.body;
    expect(batch).toMatchObject({
      number: 'GSH5Y8K20000ABC',
      numbers: ['GSH5Y8K20000ABC', 'GSH7777777'],
      stage: 'ordered',
      shippingMethod: 'sea',
      pieces: 12,
      ordersCount: 2,
      note: 'باج كبيرة — فيها فساتين وشنط',
      amounts: { paid: 1500, remaining: 500, total: 2000 },
      tracking: null,
      createdBy: { name: 'Abdelrahman Buyer' },
    });
    expect(made.body.activity[0]).toMatchObject({ action: 'batch.created', actor: { name: 'Abdelrahman Buyer' }, details: { gsh: 'GSH5Y8K20000ABC', orders: 2 } });

    // its orders: «اتطلب من شين», in the GSH — a step of the team only
    const row = (await buyer.get(`/api/admin/orders/${ids[0]}`)).body;
    expect(row.order).toMatchObject({ status: 'ordered', batch: { id: batch.id, number: 'GSH5Y8K20000ABC', stage: 'ordered' } });
    expect(row.activity[0]).toMatchObject({ action: 'order.ordered', actor: { name: 'Abdelrahman Buyer' }, batch: { number: 'GSH5Y8K20000ABC' } });
    const mine = (await customer.get(`/api/orders/${ids[0]}`)).body.order;
    expect(mine.status).toBe('payment_verified'); // the GSH step is the team's: the customer still sees «تم التحقق من الدفع»
    expect(mine.timeline.map((step) => step.status)).toEqual(['pending', 'payment_verified']);
    expect(JSON.stringify(mine)).not.toMatch(/GSH5Y8K/); // the GSH itself stays with the team

    // a SHEIN number belongs to one GSH; an order is in one GSH only
    const owner = await adminClient(['owner'], 'yasmine');
    await owner.post(`/api/admin/orders/${ids[2]}/verify-payment`).send({ receivedAmount: 1000 });
    await splitOrders([ids[2]]);
    const again = await buyer.post('/api/admin/batches').send({ numbers: ['GSH1111111', 'GSH7777777'], orderIds: [ids[2]] });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('DUPLICATE');
    expect((await orderInGsh(buyer, [ids[0]])).status).toBe(409);

    // found by its number, its tracking number or the code of an order in it; the orders page finds its orders
    expect((await buyer.get('/api/admin/batches?q=20000abc')).body.items.map((item) => item.id)).toEqual([batch.id]);
    expect((await buyer.get('/api/admin/batches?q=7777777')).body.items.map((item) => item.id)).toEqual([batch.id]); // any of its numbers
    expect((await buyer.get('/api/admin/orders?q=GSH7777777')).body.items).toHaveLength(2);
    expect((await buyer.get(`/api/admin/batches?q=${orders[0].code}`)).body.items).toHaveLength(1);
    expect((await buyer.get(`/api/admin/batches?q=${orders[2].code}`)).body.items).toHaveLength(0);
    expect((await buyer.get(`/api/admin/orders?batch=${batch.id}`)).body.items).toHaveLength(2);
    expect((await buyer.get('/api/admin/orders?q=GSH5Y8K20000ABC')).body.items).toHaveLength(2);
    expect((await buyer.get('/api/admin/batches/summary')).body).toEqual({ counts: { ordered: 1, in_transit: 0, in_saudi: 0, arrived: 0 }, total: 1 });

    // the tracking team adds the tracking number — and never sees the money
    expect((await tracker.post('/api/admin/batches').send({ numbers: [newGshNumber()], orderIds: [ids[1]] })).status).toBe(403);
    expect((await buyer.put(`/api/admin/batches/${batch.id}/tracking`).send({ number: 'EG123456' })).status).toBe(403);
    const tracked = await tracker.put(`/api/admin/batches/${batch.id}/tracking`).send({ number: ' ١٢٣٤٥ EG ', note: 'مع شركة الشحن البحري' });
    expect(tracked.status).toBe(200);
    expect(tracked.body.batch).toMatchObject({
      stage: 'in_transit',
      amounts: null,
      tracking: { number: '12345 EG', note: 'مع شركة الشحن البحري', by: 'Mohamed Tracking' },
    });
    expect((await buyer.get('/api/admin/batches?q=12345')).body.items).toHaveLength(1);

    // the details are edited together: a field left empty is cleared, and the log names what changed (never amounts)
    const edited = await buyer.put(`/api/admin/batches/${batch.id}`).send({ numbers: ['GSH5Y8K20000ABC'], shippingMethod: 'land', amountPaid: 2000, amountRemaining: 0 });
    expect(edited.status).toBe(200);
    expect(edited.body.batch).toMatchObject({
      numbers: ['GSH5Y8K20000ABC'],
      shippingMethod: 'land',
      pieces: null,
      note: '',
      amounts: { paid: 2000, remaining: 0, total: 2000 },
    });
    expect(edited.body.activity[0]).toMatchObject({
      action: 'batch.updated',
      details: { changed: ['numbers', 'shippingMethod', 'note', 'pieces', 'amountPaid', 'amountRemaining'] },
    });
    expect(Object.keys(edited.body.activity[0].details)).toEqual(['gsh', 'changed']);

    // an order put there by mistake goes back to «تم التحقق من الدفع», as if it never left it
    const removed = await buyer.delete(`/api/admin/batches/${batch.id}/orders/${ids[1]}`);
    expect(removed.status).toBe(200);
    expect(removed.body.batch.ordersCount).toBe(1);
    const back = (await customer.get(`/api/orders/${ids[1]}`)).body.order;
    expect(back.status).toBe('payment_verified');
    expect(back.timeline.map((step) => step.status)).toEqual(['pending', 'payment_verified']);
    const added = await buyer.post(`/api/admin/batches/${batch.id}/orders`).send({ orderIds: [ids[1]] });
    expect(added.status).toBe(200);
    expect(added.body.batch.ordersCount).toBe(2);
  });

  it('the bag goes step by step — tracking number, Saudi Arabia, our warehouse — and all of its orders arrive at once', async () => {
    const { ids } = await paidOrders(3);
    const buyer = await adminClient(['purchasing'], 'abdelrahman');
    const tracker = await adminClient(['tracking'], 'mohamed', 'Mohamed Tracking');
    const saudi = await adminClient(['saudi'], 'khaled', 'Khaled Saudi');
    const sorter = await adminClient(['warehouse'], 'omar', 'Omar Sorter');
    const { batch } = (await orderInGsh(buyer, ids.slice(0, 2))).body;

    // no step before its time: Saudi Arabia needs the tracking number, the warehouse needs Saudi Arabia
    expect((await saudi.post(`/api/admin/batches/${batch.id}/saudi`)).body.code).toBe('TRACKING_FIRST');
    expect((await sorter.post(`/api/admin/batches/${batch.id}/arrive`).send({})).body.code).toBe('TRACKING_FIRST');
    expect((await sorter.post(`/api/admin/orders/${ids[0]}/status`).send({ status: 'in_warehouse' })).body.code).toBe('SAUDI_FIRST');
    await tracker.put(`/api/admin/batches/${batch.id}/tracking`).send({ number: 'EG778899' });
    expect((await sorter.post(`/api/admin/batches/${batch.id}/arrive`).send({})).body.code).toBe('SAUDI_FIRST');

    // each step is its own permission: the tracking team can't confirm Saudi Arabia, Saudi Arabia can't receive the bag
    expect((await tracker.post(`/api/admin/batches/${batch.id}/saudi`)).status).toBe(403);
    const inSaudi = await saudi.post(`/api/admin/batches/${batch.id}/saudi`);
    expect(inSaudi.status).toBe(200);
    expect(inSaudi.body.batch).toMatchObject({ stage: 'in_saudi', saudiBy: 'Khaled Saudi', amounts: null });
    expect(inSaudi.body.activity[0]).toMatchObject({ action: 'batch.in_saudi', actor: { name: 'Khaled Saudi' } });
    expect((await saudi.post(`/api/admin/batches/${batch.id}/saudi`)).status).toBe(409);
    expect((await saudi.post(`/api/admin/batches/${batch.id}/arrive`).send({})).status).toBe(403);

    // one of them came early, on its own
    expect((await sorter.post(`/api/admin/orders/${ids[0]}/status`).send({ status: 'in_warehouse' })).status).toBe(200);

    expect((await buyer.post(`/api/admin/batches/${batch.id}/arrive`).send({})).status).toBe(403);
    const arrived = await sorter.post(`/api/admin/batches/${batch.id}/arrive`).send({});
    expect(arrived.status).toBe(200);
    expect(arrived.body).toMatchObject({ moved: 1, batch: { stage: 'arrived', arrivedBy: 'Omar Sorter' } });
    const statuses = await Order.find({ _id: { $in: ids } }).sort({ createdAt: 1 }).select('status').lean();
    expect(statuses.map((order) => order.status)).toEqual(['in_warehouse', 'in_warehouse', 'payment_verified']);

    // the bag is in: nothing more goes in it, and it can't be deleted
    expect((await buyer.post(`/api/admin/batches/${batch.id}/orders`).send({ orderIds: [ids[2]] })).status).toBe(409);
    expect((await buyer.delete(`/api/admin/batches/${batch.id}`)).status).toBe(409);
    expect((await buyer.delete(`/api/admin/batches/${batch.id}/orders/${ids[1]}`)).status).toBe(409);
    expect((await sorter.post(`/api/admin/batches/${batch.id}/arrive`).send({})).status).toBe(409);

    const log = (await sorter.get(`/api/admin/batches/${batch.id}`)).body.activity.map((entry) => [entry.action, entry.actor.name]);
    expect(log[0]).toEqual(['batch.arrived', 'Omar Sorter']);
  });

  it('ready once split and priced — no other confirmation; an emptied list closes it again', async () => {
    const { orders, ids } = await paidOrders(1);
    const buyer = await adminClient(['purchasing'], 'abdelrahman');
    const splitter = await adminClient(['splitter'], 'salma');
    const notReady = (body) => expect(body).toMatchObject({ code: 'ORDERS_NOT_SPLIT', message: expect.stringContaining(orders[0].code) });

    // split, not priced: still closed
    const split = await splitter.put(`/api/admin/orders/${ids[0]}/products`).send({ rev: 0, products: [{ link: 'https://ar.shein.com/B-p-33334444.html' }] });
    expect(split.body.order.readyToBuy).toBe(false);
    notReady((await orderInGsh(buyer, ids, { split: false })).body);

    // priced: ready, with who did it
    const priced = await splitter.put(`/api/admin/orders/${ids[0]}/pricing`).send({ orderPriceSar: 250, sarRate: 13.5 });
    expect(priced.body.order).toMatchObject({ readyToBuy: true, pricing: { by: 'Admin User', at: expect.any(String) } });
    expect((await buyer.get('/api/admin/orders?status=payment_verified')).body.items[0].readyToBuy).toBe(true);

    // the list emptied: closed again
    await splitter.put(`/api/admin/orders/${ids[0]}/products`).send({ rev: split.body.order.productsRev, products: [] });
    notReady((await orderInGsh(buyer, ids, { split: false })).body);
    expect((await buyer.get('/api/admin/orders?status=payment_verified')).body.items[0].readyToBuy).toBe(false);

    await splitOrders(ids);
    expect((await orderInGsh(buyer, ids, { split: false })).status).toBe(201);
  });

  it('a GSH made by mistake is deleted, and its orders go back to wait for one', async () => {
    const { ids } = await paidOrders(2);
    const buyer = await adminClient(['purchasing'], 'abdelrahman');
    const { batch } = (await orderInGsh(buyer, ids)).body;

    expect((await buyer.delete(`/api/admin/batches/${batch.id}`)).status).toBe(204);
    expect((await buyer.get(`/api/admin/batches/${batch.id}`)).status).toBe(404);
    const orders = await Order.find({ _id: { $in: ids } }).lean();
    expect(orders.every((order) => order.status === 'payment_verified' && !order.batch)).toBe(true);
    expect((await orderInGsh(buyer, ids)).status).toBe(201); // ready for a new one
  });

  it('who sees GSH and their money', async () => {
    const { ids } = await paidOrders(1);
    const buyer = await adminClient(['purchasing'], 'abdelrahman');
    const sorter = await adminClient(['warehouse'], 'omar');
    const accountant = await adminClient(['accountant'], 'mariam2');
    const support = await adminClient(['support'], 'nour');
    const { batch } = (await orderInGsh(buyer, ids, { amountPaid: 300 })).body;

    expect((await sorter.get(`/api/admin/batches/${batch.id}`)).body.batch.amounts).toBeNull();
    expect((await support.get('/api/admin/batches')).status).toBe(403);
    expect((await accountant.get('/api/admin/batches')).status).toBe(403);
    expect((await buyer.get('/api/admin/batches')).body.items[0].amounts).toMatchObject({ paid: 300 });

    const invalid = await buyer.post('/api/admin/batches').send({ numbers: ['جي اس اتش'], orderIds: [], shippingMethod: 'air', pieces: -1 });
    expect(invalid.status).toBe(422);
    expect([...new Set(invalid.body.errors.map((error) => error.field.split('.')[0]))].sort()).toEqual(['numbers', 'orderIds', 'pieces', 'shippingMethod']);
    const tooMany = await buyer.post('/api/admin/batches').send({ numbers: Array.from({ length: 11 }, (_, i) => `GSH100000${i}`), orderIds: ids });
    expect(tooMany.body.errors[0].field).toBe('numbers');
  });
});
