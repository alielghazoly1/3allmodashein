import { describe, expect, it } from 'vitest';
import { Order } from '../src/models/Order.js';
import { adminClient, client, createOrder, gshToSaudi, orderInGsh, registerCustomer } from './helpers.js';

/** A paid order — and the team around it. */
async function paidOrder() {
  const customer = client();
  await registerCustomer(customer);
  const { order } = (await createOrder(customer)).body;

  const accountant = await adminClient(['accountant'], 'mariam', 'Mariam');
  const buyer = await adminClient(['purchasing'], 'abdelrahman');
  const sorter = await adminClient(['warehouse'], 'omar', 'Omar Sorting');
  const shipper = await adminClient(['shipping'], 'hassan');
  const owner = await adminClient(['owner'], 'boss');
  await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1000 });
  return { customer, order, accountant, buyer, sorter, shipper, owner };
}

/** …bought in a GSH and arrived at the warehouse. */
async function arrivedOrder() {
  const team = await paidOrder();
  const { batch } = (await orderInGsh(team.buyer, [team.order.id])).body;
  await gshToSaudi(team.owner, batch.id);
  await team.sorter.post(`/api/admin/batches/${batch.id}/arrive`).send({});
  return team;
}

describe('«النواقص» — what is missing from an order (team only)', () => {
  it('anyone in the company marks what is missing; it is settled with who and how — a mistake deleted by its writer or the owner', async () => {
    const { customer, order, accountant, sorter, shipper, owner } = await arrivedOrder();
    const url = `/api/admin/orders/${order.id}/shortages`;

    // the whole team writes them — the shipping team too (a customer says a piece is missing)
    const added = await sorter.post(url).send({ what: 'قطعة من الفستان مجتش', qty: '١' });
    expect(added.status).toBe(200);
    expect(added.body.order.openShortages).toBe(1);
    expect(added.body.order.shortages).toEqual([
      expect.objectContaining({ productLink: null, what: 'قطعة من الفستان مجتش', qty: 1, by: 'Omar Sorting', byId: expect.any(String), resolved: false }),
    ]);
    expect(added.body.activity[0]).toMatchObject({ action: 'order.shortage_added', actor: { name: 'Omar Sorting' } });
    expect((await shipper.post(url).send({ what: 'الشنطة الهدية', qty: 1 })).body.order.openShortages).toBe(2);
    expect((await sorter.post(url).send({ product: '0123456789abcdef01234567', what: 'x' })).status).toBe(422);
    expect((await sorter.post(url).send({ what: '   ' })).status).toBe(422);

    // their own page: the orders with a shortage still open — for everyone working in the company
    for (const roles of [['tracking'], ['saudi'], ['support'], ['editor'], ['splitter'], ['purchasing']]) {
      const member = await adminClient(roles, `short-${roles[0]}`);
      const page = await member.get('/api/admin/shortages');
      expect(page.status).toBe(200);
      expect(page.body.items.map((row) => row.code)).toEqual([order.code]);
    }
    const open = (await sorter.get('/api/admin/shortages?state=open')).body;
    expect(open.items[0]).toMatchObject({
      id: order.id,
      code: order.code,
      status: 'in_warehouse',
      customer: { name: expect.any(String) },
      batch: { number: expect.any(String) },
      openShortages: 2,
      shortages: [{ what: 'قطعة من الفستان مجتش', by: 'Omar Sorting' }, { what: 'الشنطة الهدية', by: 'Admin User' }],
    });
    expect(JSON.stringify(open.items[0])).not.toMatch(/receivedAmount|orderPriceSar|sarRate/); // never money
    expect((await sorter.get('/api/admin/shortages/summary')).body).toEqual({ open: 1, resolved: 0 });
    expect((await sorter.get('/api/admin/shortages?q=الشنطة')).body.items).toHaveLength(1);
    expect((await sorter.get(`/api/admin/shortages?q=${order.code.toLowerCase()}`)).body.items).toHaveLength(1);
    expect((await sorter.get('/api/admin/shortages?q=مش موجود')).body.items).toHaveLength(0);
    expect((await sorter.get('/api/admin/orders/summary')).body).not.toHaveProperty('shortages'); // not on the orders page any more

    // settled by the payments reviewer (a refund), with how — and opened again
    const [first, second] = (await sorter.get(`/api/admin/orders/${order.id}`)).body.order.shortages;
    expect((await accountant.patch(`${url}/${first.id}`).send({ resolved: true })).status).toBe(422);
    const settled = await accountant.patch(`${url}/${first.id}`).send({ resolved: true, resolution: 'رجّعنا تمن القطعة' });
    expect(settled.status).toBe(200);
    expect(settled.body.order.openShortages).toBe(1);
    expect(settled.body.order.shortages[0]).toMatchObject({ resolved: true, resolution: 'رجّعنا تمن القطعة', resolvedBy: 'Mariam' });
    expect((await accountant.patch(`${url}/${first.id}`).send({ resolved: true, resolution: 'تاني' })).body.order.openShortages).toBe(1);
    const reopened = await sorter.patch(`${url}/${first.id}`).send({ resolved: false });
    expect(reopened.body.order.openShortages).toBe(2);
    expect(reopened.body.order.shortages[0]).toMatchObject({ resolved: false, resolution: null, resolvedBy: null });
    expect(reopened.body.activity[0].action).toBe('order.shortage_reopened');

    // a mistake is deleted by whoever wrote it, or the owner — the others settle it
    expect((await accountant.delete(`${url}/${second.id}`)).body.code).toBe('NOT_YOUR_SHORTAGE');
    expect((await sorter.delete(`${url}/${second.id}`)).status).toBe(403); // written by the shipping team
    const removed = await shipper.delete(`${url}/${second.id}`);
    expect(removed.body.order.shortages).toHaveLength(1);
    expect(removed.body.order.openShortages).toBe(1);
    expect((await shipper.delete(`${url}/${second.id}`)).status).toBe(404);

    // all settled: the order moves to «اتحلت»; the owner deletes anyone's
    await sorter.patch(`${url}/${first.id}`).send({ resolved: true, resolution: 'اتبعتت مع الطلب الجاي' });
    expect((await sorter.get('/api/admin/shortages/summary')).body).toEqual({ open: 0, resolved: 1 });
    expect((await sorter.get('/api/admin/shortages')).body.items).toHaveLength(0);
    expect((await sorter.get('/api/admin/shortages?state=resolved')).body.items.map((row) => row.code)).toEqual([order.code]);
    const byOwner = await owner.delete(`${url}/${first.id}`);
    expect(byOwner.status).toBe(200);
    expect(byOwner.body.order).toMatchObject({ openShortages: 0, shortages: [] });
    expect((await sorter.get('/api/admin/shortages/summary')).body).toEqual({ open: 0, resolved: 0 });

    // the customer never sees them
    const mine = (await customer.get(`/api/orders/${order.id}`)).body.order;
    expect(mine.shortages).toBeUndefined();
    expect(mine.openShortages).toBeUndefined();
  });

  it('two people settling the same shortage at once: the counts stay right', async () => {
    const { order, sorter, accountant } = await arrivedOrder();
    const url = `/api/admin/orders/${order.id}/shortages`;
    const { shortages } = (await sorter.post(url).send({ what: 'فستان', qty: 2 })).body.order;
    const both = await Promise.all([
      sorter.patch(`${url}/${shortages[0].id}`).send({ resolved: true, resolution: 'اتبعت' }),
      accountant.patch(`${url}/${shortages[0].id}`).send({ resolved: true, resolution: 'رجعنا الفلوس' }),
    ]);
    expect(both.every((res) => [200, 409].includes(res.status))).toBe(true);
    const saved = await Order.findById(order.id).lean();
    expect(saved).toMatchObject({ openShortages: 0, resolvedShortages: 1 });
  });

  it('starts once the order is in the warehouse — and still works after delivery', async () => {
    const { order, sorter, owner } = await paidOrder();
    const url = `/api/admin/orders/${order.id}/shortages`;
    expect((await sorter.post(url).send({ what: 'فستان', qty: 1 })).status).toBe(409);

    const { batch } = (await orderInGsh(owner, [order.id])).body;
    await gshToSaudi(owner, batch.id);
    await owner.post(`/api/admin/batches/${batch.id}/arrive`).send({});
    await owner.post(`/api/admin/orders/${order.id}/sort`);
    await owner.post(`/api/admin/orders/${order.id}/status`).send({ status: 'shipping' });
    const delivered = await owner.post(`/api/admin/orders/${order.id}/status`).send({ status: 'delivered' });
    expect(delivered.body.order.status).toBe('delivered');

    const late = await sorter.post(url).send({ what: 'العميل بيقول البلوزة مجتش', qty: 1 });
    expect(late.status).toBe(200);
    expect(late.body.order.openShortages).toBe(1);
  });
});
