import { describe, expect, it } from 'vitest';
import { Batch } from '../src/models/Batch.js';
import { Order } from '../src/models/Order.js';
import { adminClient, client, createOrder, newGshNumber, orderInGsh, priceOrders, registerCustomer } from './helpers.js';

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
  it('the GSH team groups priced orders under the SHEIN numbers — each with its riyals and gift card, who made it, land or sea', async () => {
    const { customer, orders, ids } = await paidOrders(3, 2);
    const buyer = await adminClient(['purchasing'], 'abdelrahman', 'Abdelrahman Buyer');
    const tracker = await adminClient(['tracking'], 'mohamed', 'Mohamed Tracking');
    const purchases = [
      { number: ' gsh5y8k20000abc ', amountSar: '١٬٢٥٠٫٥', card: '1111 2222 3333 4444' }, // SHEIN split the purchase: two numbers
      { number: 'gsh7777777', amountSar: 99.99 },
    ];

    // paid but not priced yet («في انتظار التسعير»): no GSH before «مسؤول التسعير» prices it
    const notPriced = await buyer.post('/api/admin/batches').send({ purchases, orderIds: ids });
    expect(notPriced.status).toBe(409);
    expect(notPriced.body.code).toBe('ORDERS_NOT_PRICED');
    expect(notPriced.body.message).toContain(orders[0].code);
    expect(notPriced.body.message).not.toContain(orders[2].code);
    await priceOrders(ids.slice(0, 2));

    // an order still waiting for its payment check can't be bought — even priced
    await priceOrders([ids[2]]);
    const notReady = await buyer.post('/api/admin/batches').send({ purchases, orderIds: ids });
    expect(notReady.status).toBe(409);
    expect(notReady.body.code).toBe('ORDERS_NOT_READY');
    expect(notReady.body.message).toContain(orders[2].code);
    expect(await Order.countDocuments({ status: 'ordered' })).toBe(0);
    expect(await Order.countDocuments({ status: 'priced' })).toBe(2);

    const made = await buyer.post('/api/admin/batches').send({ purchases, orderIds: ids.slice(0, 2), shippingMethod: 'sea', note: 'باج كبيرة — فيها فساتين وشنط' });
    expect(made.status).toBe(201);
    const { batch } = made.body;
    expect(batch).toMatchObject({
      number: 'GSH5Y8K20000ABC',
      numbers: ['GSH5Y8K20000ABC', 'GSH7777777'],
      purchases: [
        { id: expect.any(String), number: 'GSH5Y8K20000ABC', amountSar: 1250.5, card: { hint: '••••4444' } },
        { id: expect.any(String), number: 'GSH7777777', amountSar: 99.99, card: null },
      ],
      totalSar: 1350.49, // counted in halalas: never 1350.4899999
      stage: 'ordered',
      shippingMethod: 'sea',
      pieces: 6, // its orders' products, from the pricing (3 + 3) — never typed
      ordersCount: 2,
      note: 'باج كبيرة — فيها فساتين وشنط',
      trackings: [],
      rev: 0,
      createdBy: { name: 'Abdelrahman Buyer' },
    });
    expect(made.body.activity[0]).toMatchObject({ action: 'batch.created', actor: { name: 'Abdelrahman Buyer' }, details: { gsh: 'GSH5Y8K20000ABC', orders: 2, sar: 1350.49 } });
    // the gift card is never in the database as it was typed
    const saved = await Batch.findById(batch.id).lean();
    expect(JSON.stringify(saved)).not.toMatch(/1111222233334444|1111 2222/);
    expect(saved.purchases[0]).toMatchObject({ cardHint: '••••4444', card: { iv: expect.any(String), tag: expect.any(String), data: expect.any(String) } });
    expect(JSON.stringify(made.body)).not.toMatch(/1111222233334444/);

    // its orders: «اتطلب من شي إن», in the GSH — a step of the team only
    const row = (await buyer.get(`/api/admin/orders/${ids[0]}`)).body;
    expect(row.order).toMatchObject({ status: 'ordered', batch: { id: batch.id, number: 'GSH5Y8K20000ABC', stage: 'ordered', trackingNumbers: [] } });
    expect(row.activity[0]).toMatchObject({ action: 'order.ordered', actor: { name: 'Abdelrahman Buyer' }, batch: { number: 'GSH5Y8K20000ABC' } });
    const mine = (await customer.get(`/api/orders/${ids[0]}`)).body.order;
    expect(mine.status).toBe('payment_verified'); // pricing and the GSH are the team's: the customer still sees «تم التحقق من الدفع»
    expect(mine.timeline.map((step) => step.status)).toEqual(['pending', 'payment_verified']);
    expect((await buyer.get(`/api/admin/orders/${ids[0]}`)).body.order.timeline.map((step) => step.status)).toEqual([
      'pending',
      'payment_verified',
      'priced',
      'ordered',
    ]);
    expect(JSON.stringify(mine)).not.toMatch(/GSH5Y8K/); // the GSH itself stays with the team

    // a SHEIN number belongs to one GSH (named on its row); an order is in one GSH only
    const owner = await adminClient(['owner'], 'yasmine');
    await owner.post(`/api/admin/orders/${ids[2]}/verify-payment`).send({ receivedAmount: 1000 });
    await priceOrders([ids[2]]);
    const again = await buyer.post('/api/admin/batches').send({ purchases: [{ number: 'GSH1111111', amountSar: 5 }, { number: 'GSH7777777', amountSar: 5 }], orderIds: [ids[2]] });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('DUPLICATE');
    expect(again.body.errors).toEqual([{ field: 'purchases.1.number', message: 'الرقم ده متسجل في GSH GSH5Y8K20000ABC' }]);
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
    // …and by the whole number of its gift card — for the people who see its money only
    expect((await buyer.get('/api/admin/batches?q=1111-2222-3333-4444')).body.items.map((item) => item.id)).toEqual([batch.id]);
    expect((await buyer.get('/api/admin/batches?q=4444')).body.items).toHaveLength(0); // never by a part of it
    expect((await tracker.get('/api/admin/batches?q=1111222233334444')).body.items).toHaveLength(0);

    // the tracking team adds tracking numbers — and never sees the money
    expect((await tracker.post('/api/admin/batches').send({ purchases: [{ number: newGshNumber(), amountSar: 1 }], orderIds: [ids[1]] })).status).toBe(403);
    expect((await buyer.post(`/api/admin/batches/${batch.id}/trackings`).send({ numbers: ['EG123456'] })).status).toBe(403);
    const tracked = await tracker.post(`/api/admin/batches/${batch.id}/trackings`).send({ numbers: [' ١٢٣٤٥ eg '], note: 'مع شركة الشحن البحري' });
    expect(tracked.status).toBe(200);
    expect(tracked.body.batch).toMatchObject({
      stage: 'in_transit',
      totalSar: null,
      purchases: [{ number: 'GSH5Y8K20000ABC' }, { number: 'GSH7777777' }],
      trackings: [{ id: expect.any(String), number: '12345 EG', note: 'مع شركة الشحن البحري', by: 'Mohamed Tracking' }],
    });
    expect(tracked.body.batch.purchases[0]).not.toHaveProperty('amountSar');
    expect(tracked.body.batch.purchases[0]).not.toHaveProperty('card');
    expect(tracked.body.activity.find((entry) => entry.action === 'batch.created').details).toEqual({ gsh: 'GSH5Y8K20000ABC', orders: 2 });
    expect((await buyer.get('/api/admin/batches?q=12345')).body.items).toHaveLength(1);
    expect((await buyer.get(`/api/admin/orders/${ids[0]}`)).body.order.batch.trackingNumbers).toEqual(['12345 EG']);

    // the details are edited together: a row keeps its card unless another one is written; the log names what changed
    const [first, second] = batch.purchases;
    const edited = await buyer.put(`/api/admin/batches/${batch.id}`).send({
      purchases: [
        { id: first.id, number: 'GSH5Y8K20000ABD', amountSar: 1250.5 }, // a typo corrected: the card stays with it
        { id: second.id, number: 'GSH7777777', amountSar: 100, card: '5555-6666-7777-8888' },
      ],
      shippingMethod: 'land',
      rev: 0,
    });
    expect(edited.status).toBe(200);
    expect(edited.body.batch).toMatchObject({
      number: 'GSH5Y8K20000ABD',
      purchases: [
        { id: first.id, number: 'GSH5Y8K20000ABD', amountSar: 1250.5, card: { hint: '••••4444' } },
        { id: second.id, number: 'GSH7777777', amountSar: 100, card: { hint: '••••8888' } },
      ],
      totalSar: 1350.5,
      shippingMethod: 'land',
      note: '',
      rev: 1,
    });
    expect(edited.body.activity[0]).toMatchObject({ action: 'batch.updated', details: { gsh: 'GSH5Y8K20000ABD', changed: ['purchases', 'shippingMethod', 'note'], sar: 1350.5, sarBefore: 1350.49 } });
    // the tracking team sees what changed, never the riyals
    expect((await tracker.get(`/api/admin/batches/${batch.id}`)).body.activity[0].details).toEqual({ gsh: 'GSH5Y8K20000ABD', changed: ['purchases', 'shippingMethod', 'note'] });

    // a form opened before that save can't overwrite it; nor can one with a row the GSH doesn't have
    const stale = await buyer.put(`/api/admin/batches/${batch.id}`).send({ purchases: [{ number: 'GSH5Y8K20000ABC', amountSar: 1 }], rev: 0 });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('BATCH_CHANGED');
    const ghost = await buyer.put(`/api/admin/batches/${batch.id}`).send({ purchases: [{ id: ids[0], number: 'GSH5Y8K20000ABC', amountSar: 1 }], rev: 1 });
    expect(ghost.body.code).toBe('BATCH_CHANGED');
    // the same details again: nothing saved, nothing logged
    const same = await buyer.put(`/api/admin/batches/${batch.id}`).send({
      purchases: [
        { id: first.id, number: 'GSH5Y8K20000ABD', amountSar: 1250.5 },
        { id: second.id, number: 'GSH7777777', amountSar: 100, card: '5555666677778888' }, // retyped the same
      ],
      shippingMethod: 'land',
      rev: 1,
    });
    expect(same.body.batch.rev).toBe(1);
    expect(same.body.activity.filter((entry) => entry.action === 'batch.updated')).toHaveLength(1);
    // a card taken off
    const off = await buyer.put(`/api/admin/batches/${batch.id}`).send({ purchases: [{ id: first.id, number: 'GSH5Y8K20000ABD', amountSar: 1250.5, card: null }], shippingMethod: 'land', rev: 1 });
    expect(off.body.batch).toMatchObject({ numbers: ['GSH5Y8K20000ABD'], purchases: [{ card: null }], totalSar: 1250.5, rev: 2 });
    expect((await Batch.findById(batch.id).lean()).purchases[0]).not.toHaveProperty('cardLookup');

    // an order put there by mistake goes back to «في انتظار الطلب من شي إن», as if it never left it — its pieces with it
    const removed = await buyer.delete(`/api/admin/batches/${batch.id}/orders/${ids[1]}`);
    expect(removed.status).toBe(200);
    expect(removed.body.batch).toMatchObject({ ordersCount: 1, pieces: 3 });
    const back = (await customer.get(`/api/orders/${ids[1]}`)).body.order;
    expect(back.status).toBe('payment_verified');
    expect(back.timeline.map((step) => step.status)).toEqual(['pending', 'payment_verified']);
    const backForTeam = (await buyer.get(`/api/admin/orders/${ids[1]}`)).body.order;
    expect(backForTeam).toMatchObject({ status: 'priced', batch: null });
    expect(backForTeam.timeline.map((step) => step.status)).toEqual(['pending', 'payment_verified', 'priced']);
    const added = await buyer.post(`/api/admin/batches/${batch.id}/orders`).send({ orderIds: [ids[1]] });
    expect(added.status).toBe(200);
    expect(added.body.batch).toMatchObject({ ordersCount: 2, pieces: 6 });

    // priced again with more products: the GSH's pieces follow
    const pricer = await adminClient(['splitter'], 'salma2', 'Salma Pricing');
    await pricer.put(`/api/admin/orders/${ids[1]}/pricing`).send({ orderPriceSar: 100, sarRate: 13, itemsCount: 5 });
    expect((await buyer.get(`/api/admin/batches/${batch.id}`)).body.batch.pieces).toBe(8);
    expect((await buyer.get('/api/admin/batches')).body.items[0].pieces).toBe(8);
  });

  it('the gift cards a GSH was paid with: read by its team and the people who see money — each time in the log', async () => {
    const { ids } = await paidOrders(1);
    const buyer = await adminClient(['purchasing'], 'abdelrahman', 'Abdelrahman Buyer');
    const { batch } = (
      await orderInGsh(buyer, ids, {
        purchases: [
          { number: 'GSH1234567', amountSar: 10, card: 'ab12 cd34 ef56' },
          { number: 'GSH7654321', amountSar: 20 },
        ],
      })
    ).body;

    for (const roles of [['tracking'], ['warehouse'], ['saudi']]) {
      const member = await adminClient(roles, `reveal-${roles[0]}`);
      expect((await member.post(`/api/admin/batches/${batch.id}/cards`)).status).toBe(403);
    }
    const shown = await buyer.post(`/api/admin/batches/${batch.id}/cards`);
    expect(shown.status).toBe(200);
    expect(shown.headers['cache-control']).toBe('no-store');
    expect(shown.body).toEqual({ cards: [{ id: batch.purchases[0].id, number: 'GSH1234567', card: 'AB12CD34EF56' }] });
    const owner = await adminClient(['owner'], 'yasmine', 'Yasmine Owner');
    expect((await owner.post(`/api/admin/batches/${batch.id}/cards`)).body.cards[0].card).toBe('AB12CD34EF56');

    const log = (await owner.get(`/api/admin/batches/${batch.id}`)).body.activity.filter((entry) => entry.action === 'batch.card_revealed');
    expect(log.map((entry) => [entry.actor.name, entry.details])).toEqual([
      ['Yasmine Owner', { gsh: 'GSH1234567', cards: 1 }],
      ['Abdelrahman Buyer', { gsh: 'GSH1234567', cards: 1 }],
    ]);
    // a card the database was changed under can't be read: never something else
    await Batch.updateOne({ _id: batch.id }, { $set: { 'purchases.0.card.data': Buffer.from('tampered').toString('base64') } });
    expect((await buyer.post(`/api/admin/batches/${batch.id}/cards`)).body.cards[0].card).toBeNull();
  });

  it('several tracking numbers on one GSH: added together, each corrected or taken off — never twice, never lost', async () => {
    const { ids } = await paidOrders(1);
    const buyer = await adminClient(['purchasing'], 'abdelrahman');
    const tracker = await adminClient(['tracking'], 'mohamed', 'Mohamed Tracking');
    const saudi = await adminClient(['saudi'], 'khaled');
    const { batch } = (await orderInGsh(buyer, ids)).body;
    const url = `/api/admin/batches/${batch.id}/trackings`;

    const added = await tracker.post(url).send({ numbers: ['AA111', 'bb222'], note: 'كرتونتين' });
    expect(added.body.batch).toMatchObject({ stage: 'in_transit', trackings: [{ number: 'AA111', note: 'كرتونتين' }, { number: 'BB222', note: 'كرتونتين' }] });
    expect(added.body.activity[0]).toMatchObject({ action: 'batch.tracking', details: { tracking: 'AA111، BB222' } });

    // one the GSH has already, or the same one twice: refused on its row
    const twice = await tracker.post(url).send({ numbers: ['CC333', 'aa111'] });
    expect(twice.status).toBe(422);
    expect(twice.body.errors).toEqual([{ field: 'numbers.1', message: 'الرقم ده متسجل على الـ GSH دي خلاص' }]);
    expect((await tracker.post(url).send({ numbers: ['DD444', 'dd444'] })).body.errors[0].field).toBe('numbers.1');
    // two people adding the same number at the same moment: it is written once
    const both = await Promise.all([tracker.post(url).send({ numbers: ['EE555'] }), tracker.post(url).send({ numbers: ['EE555'] })]);
    const [won, lost] = both.map((res) => res.status).sort();
    expect(won).toBe(200);
    expect([409, 422]).toContain(lost); // at the same moment, or just after it was written
    expect((await Batch.findById(batch.id).lean()).trackings.map((entry) => entry.number)).toEqual(['AA111', 'BB222', 'EE555']);
    // no more than GSH.maxTrackings
    const full = await tracker.post(url).send({ numbers: Array.from({ length: 18 }, (_, i) => `ZZ${100 + i}`) });
    expect(full.status).toBe(422);

    // one corrected: who did it kept on it; to a number it has already: refused
    const [aa, bb, ee] = (await tracker.get(`/api/admin/batches/${batch.id}`)).body.batch.trackings;
    const fixed = await tracker.put(`${url}/${bb.id}`).send({ number: 'BB2222', note: '' });
    expect(fixed.body.batch.trackings[1]).toMatchObject({ id: bb.id, number: 'BB2222', note: '', by: 'Mohamed Tracking', editedBy: 'Mohamed Tracking' });
    expect(fixed.body.activity[0].details).toMatchObject({ tracking: 'BB2222', edited: true, was: 'BB222' });
    expect((await tracker.put(`${url}/${bb.id}`).send({ number: 'AA111' })).body.errors).toEqual([{ field: 'number', message: 'الرقم ده متسجل على الـ GSH دي خلاص' }]);
    expect((await tracker.put(`${url}/${ids[0]}`).send({ number: 'XX999' })).status).toBe(404);
    expect((await buyer.delete(`${url}/${aa.id}`)).status).toBe(403);

    // taken off: the last one makes it wait for a tracking number again
    for (const entry of [aa, ee]) expect((await tracker.delete(`${url}/${entry.id}`)).status).toBe(200);
    const last = await tracker.delete(`${url}/${bb.id}`);
    expect(last.body.batch).toMatchObject({ stage: 'ordered', trackings: [] });
    expect(last.body.activity[0].details).toMatchObject({ tracking: 'BB2222', removed: true });

    // in Saudi Arabia it keeps one at least; once arrived, nothing changes
    const [one] = (await tracker.post(url).send({ numbers: ['SA1000'] })).body.batch.trackings;
    await saudi.post(`/api/admin/batches/${batch.id}/saudi`);
    expect((await tracker.delete(`${url}/${one.id}`)).body.code).toBe('LAST_TRACKING');
    const [, two] = (await tracker.post(url).send({ numbers: ['EG2000'] })).body.batch.trackings; // the leg to Egypt
    expect((await tracker.delete(`${url}/${one.id}`)).status).toBe(200);
    const owner = await adminClient(['owner'], 'yasmine');
    await owner.post(`/api/admin/batches/${batch.id}/arrive`).send({});
    expect((await tracker.post(url).send({ numbers: ['LATE1'] })).status).toBe(409);
    expect((await tracker.put(`${url}/${two.id}`).send({ number: 'LATE2' })).status).toBe(409);
    expect((await tracker.delete(`${url}/${two.id}`)).status).toBe(409);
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
    await tracker.post(`/api/admin/batches/${batch.id}/trackings`).send({ numbers: ['EG778899'] });
    expect((await sorter.post(`/api/admin/batches/${batch.id}/arrive`).send({})).body.code).toBe('SAUDI_FIRST');

    // each step is its own permission: the tracking team can't confirm Saudi Arabia, Saudi Arabia can't receive the bag
    expect((await tracker.post(`/api/admin/batches/${batch.id}/saudi`)).status).toBe(403);
    const inSaudi = await saudi.post(`/api/admin/batches/${batch.id}/saudi`);
    expect(inSaudi.status).toBe(200);
    expect(inSaudi.body.batch).toMatchObject({ stage: 'in_saudi', saudiBy: 'Khaled Saudi', totalSar: null });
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

  it('saving the pricing (price in riyals, its rate, how many products) moves it on to wait for SHEIN — no other step', async () => {
    const { orders, ids } = await paidOrders(1);
    const buyer = await adminClient(['purchasing'], 'abdelrahman');
    const pricer = await adminClient(['splitter'], 'salma', 'Salma Pricing');
    const url = `/api/admin/orders/${ids[0]}/pricing`;

    const refused = await orderInGsh(buyer, ids, { priced: false });
    expect(refused.body).toMatchObject({ code: 'ORDERS_NOT_PRICED', message: expect.stringContaining(orders[0].code) });
    expect((await buyer.get('/api/admin/orders?status=payment_verified')).body.items[0]).toMatchObject({ readyToBuy: false, itemsCount: null });
    // the step has no button of its own: only the pricing moves it
    expect((await pricer.post(`/api/admin/orders/${ids[0]}/status`).send({ status: 'priced' })).status).toBe(422);

    // all three are needed
    expect((await pricer.put(url).send({ orderPriceSar: 250, sarRate: 13.5 })).status).toBe(422);
    expect((await buyer.put(url).send({ orderPriceSar: 250, sarRate: 13.5, itemsCount: 4 })).status).toBe(403);
    const priced = await pricer.put(url).send({ orderPriceSar: 250, sarRate: 13.5, itemsCount: '٤' });
    expect(priced.body.order).toMatchObject({ status: 'priced', readyToBuy: true, itemsCount: 4, pricing: { by: 'Salma Pricing', at: expect.any(String) } });
    expect(priced.body.order.timeline.at(-1)).toMatchObject({ status: 'priced', by: { name: 'Salma Pricing' } });
    expect(priced.body.activity[0]).toMatchObject({ action: 'order.priced', actor: { name: 'Salma Pricing' } });
    // the GSH buyer sees the count, not the money — in its own tab
    expect((await buyer.get('/api/admin/orders?status=payment_verified')).body.items).toHaveLength(0);
    expect((await buyer.get('/api/admin/orders?status=priced')).body.items[0]).toMatchObject({ readyToBuy: true, itemsCount: 4 });
    expect((await buyer.get('/api/admin/orders/summary')).body.counts).toMatchObject({ payment_verified: 0, priced: 1 });
    expect((await buyer.get(`/api/admin/orders/${ids[0]}`)).body.order).toMatchObject({ itemsCount: 4, payment: null });

    // a correction later only changes the numbers: the order stays where it is, its step written once
    const corrected = await pricer.put(url).send({ orderPriceSar: 260, sarRate: 13.5, itemsCount: 4 });
    expect(corrected.body.order.status).toBe('priced');
    expect(corrected.body.order.timeline.filter((step) => step.status === 'priced')).toHaveLength(1);
    // the same numbers again: nothing saved, nothing logged
    const same = await pricer.put(url).send({ orderPriceSar: 260, sarRate: 13.5, itemsCount: 4 });
    expect(same.body.activity.filter((entry) => entry.action === 'order.priced')).toHaveLength(2);

    expect((await orderInGsh(buyer, ids, { priced: false })).status).toBe(201);
  });

  it('priced while the payment is being checked: it moves on as soon as the payment is confirmed, written for the pricer', async () => {
    const { ids } = await paidOrders(2, 0);
    const accountant = await adminClient(['accountant'], 'mariam', 'Mariam Accountant');
    const pricer = await adminClient(['splitter'], 'salma', 'Salma Pricing');

    const early = await pricer.put(`/api/admin/orders/${ids[0]}/pricing`).send({ orderPriceSar: 100, sarRate: 13, itemsCount: 2 });
    expect(early.body.order).toMatchObject({ status: 'pending', readyToBuy: true });

    const verified = await accountant.post(`/api/admin/orders/${ids[0]}/verify-payment`).send({ receivedAmount: 1000 });
    expect(verified.body.order.status).toBe('priced');
    expect(verified.body.order.timeline.slice(-2)).toMatchObject([
      { status: 'payment_verified', by: { name: 'Mariam Accountant' } },
      { status: 'priced', by: { name: 'Salma Pricing' } },
    ]);
    // not priced: it waits for its pricing
    expect((await accountant.post(`/api/admin/orders/${ids[1]}/verify-payment`).send({ receivedAmount: 1000 })).body.order.status).toBe('payment_verified');

    // a refused payment can't be priced
    const { ids: refusedIds } = await paidOrders(1, 0, '01099999999');
    await accountant.post(`/api/admin/orders/${refusedIds[0]}/reject`).send({ reason: 'الوصل مش واضح' });
    expect((await pricer.put(`/api/admin/orders/${refusedIds[0]}/pricing`).send({ orderPriceSar: 100, sarRate: 13, itemsCount: 2 })).status).toBe(409);
  });

  it('a GSH made by mistake is deleted, and its orders go back to wait for one', async () => {
    const { ids } = await paidOrders(2);
    const buyer = await adminClient(['purchasing'], 'abdelrahman');
    const { batch } = (await orderInGsh(buyer, ids)).body;

    expect((await buyer.delete(`/api/admin/batches/${batch.id}`)).status).toBe(204);
    expect((await buyer.get(`/api/admin/batches/${batch.id}`)).status).toBe(404);
    const orders = await Order.find({ _id: { $in: ids } }).lean();
    expect(orders.every((order) => order.status === 'priced' && !order.batch)).toBe(true);
    expect((await orderInGsh(buyer, ids)).status).toBe(201); // ready for a new one
  });

  it('who sees GSH and their money', async () => {
    const { ids } = await paidOrders(1);
    const buyer = await adminClient(['purchasing'], 'abdelrahman');
    const sorter = await adminClient(['warehouse'], 'omar');
    const accountant = await adminClient(['accountant'], 'mariam2');
    const support = await adminClient(['support'], 'nour');
    const { batch } = (await orderInGsh(buyer, ids, { purchases: [{ number: 'GSH3000000', amountSar: 300, card: '99998888' }] })).body;

    const forSorter = (await sorter.get(`/api/admin/batches/${batch.id}`)).body.batch;
    expect(forSorter).toMatchObject({ totalSar: null });
    expect(forSorter.purchases).toEqual([{ id: expect.any(String), number: 'GSH3000000' }]); // no riyals, no card
    expect((await support.get('/api/admin/batches')).status).toBe(403);
    expect((await accountant.get('/api/admin/batches')).status).toBe(403);
    expect((await buyer.get('/api/admin/batches')).body.items[0]).toMatchObject({ totalSar: 300, purchases: [{ amountSar: 300, card: { hint: '••••8888' } }] });

    const invalid = await buyer.post('/api/admin/batches').send({ purchases: [{ number: 'جي اس اتش', amountSar: 0 }], orderIds: [], shippingMethod: 'air', pieces: 4 });
    expect(invalid.status).toBe(422);
    expect(invalid.body.errors.map((error) => error.field).sort()).toEqual(['', 'orderIds', 'purchases.0.amountSar', 'purchases.0.number', 'shippingMethod']);
    const tooMany = await buyer.post('/api/admin/batches').send({ purchases: Array.from({ length: 11 }, (_, i) => ({ number: `GSH100000${i}`, amountSar: 1 })), orderIds: ids });
    expect(tooMany.body.errors[0].field).toBe('purchases');
    // riyals are written to the halala, never more
    const halalas = await buyer.post('/api/admin/batches').send({ purchases: [{ number: 'GSH4000000', amountSar: '10.005' }], orderIds: ids });
    expect(halalas.body.errors).toEqual([{ field: 'purchases.0.amountSar', message: 'المبلغ بالريال أقصاه رقمين بعد العلامة (هللات)' }]);
  });
});
