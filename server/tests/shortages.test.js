import { describe, expect, it } from 'vitest';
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
  it('the sorting team marks what is missing, and it is settled with who and how', async () => {
    const { customer, order, accountant, sorter, shipper } = await arrivedOrder();
    const url = `/api/admin/orders/${order.id}/shortages`;

    // only the sorting team writes them
    expect((await shipper.post(url).send({ what: 'فستان', qty: 1 })).status).toBe(403);

    const added = await sorter.post(url).send({ what: 'قطعة من الفستان مجتش', qty: '١' });
    expect(added.status).toBe(200);
    expect(added.body.order.openShortages).toBe(1);
    expect(added.body.order.shortages).toEqual([
      expect.objectContaining({ productLink: null, what: 'قطعة من الفستان مجتش', qty: 1, by: 'Omar Sorting', resolved: false }),
    ]);
    expect(added.body.activity[0]).toMatchObject({ action: 'order.shortage_added', actor: { name: 'Omar Sorting' } });

    // another one; there is no product list to point at any more
    expect((await sorter.post(url).send({ what: 'الشنطة الهدية', qty: 1 })).body.order.openShortages).toBe(2);
    expect((await sorter.post(url).send({ product: '0123456789abcdef01234567', what: 'x' })).status).toBe(422);
    expect((await sorter.post(url).send({ what: '   ' })).status).toBe(422);

    // the orders list: «فيها نواقص»
    expect((await sorter.get('/api/admin/orders/summary')).body.shortages).toBe(1);
    const list = (await sorter.get('/api/admin/orders?shortage=open')).body.items;
    expect(list.map((row) => row.id)).toEqual([order.id]);
    expect(list[0].openShortages).toBe(2);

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

    // a mistake is deleted (only by the sorting team)
    expect((await accountant.delete(`${url}/${second.id}`)).status).toBe(403);
    const removed = await sorter.delete(`${url}/${second.id}`);
    expect(removed.body.order.shortages).toHaveLength(1);
    expect(removed.body.order.openShortages).toBe(1);
    expect((await sorter.delete(`${url}/${second.id}`)).status).toBe(404);

    // the customer never sees them
    const mine = (await customer.get(`/api/orders/${order.id}`)).body.order;
    expect(mine.shortages).toBeUndefined();
    expect(mine.openShortages).toBeUndefined();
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
