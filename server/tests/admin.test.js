import { describe, expect, it } from 'vitest';
import { PNG, adminClient, client, createOrder, gshToSaudi, orderInGsh, registerCustomer, sessionUser } from './helpers.js';

async function customerWithOrder() {
  const c = client();
  await registerCustomer(c);
  const res = await createOrder(c);
  return { customer: c, orderId: res.body.order.id };
}

describe('admin dashboard', () => {
  it('runs the whole order lifecycle, each step by the right role', async () => {
    const { customer, orderId } = await customerWithOrder();
    const accountant = await adminClient(['accountant']);
    const buyer = await adminClient(['purchasing']);
    const warehouse = await adminClient(['warehouse']);
    const shipping = await adminClient(['shipping']);
    const owner = await adminClient(['owner']);

    // The sorting team cannot confirm payments.
    expect((await warehouse.post(`/api/admin/orders/${orderId}/verify-payment`).send({ receivedAmount: 1500 })).status).toBe(403);

    const verified = await accountant
      .post(`/api/admin/orders/${orderId}/verify-payment`)
      .send({ receivedAmount: '1,500' }); // the amount only — the price is «مسؤول التسعير»'s
    expect(verified.status).toBe(200);
    expect(verified.body.order.status).toBe('payment_verified');
    expect(verified.body.order.payment).toMatchObject({ receivedAmount: 1500, orderPriceSar: null });
    // the price in riyals (Arabic digits are fine) and its rate: the owner can, the payment reviewer can't
    expect((await accountant.put(`/api/admin/orders/${orderId}/pricing`).send({ orderPriceSar: '350', sarRate: '13', itemsCount: 2 })).status).toBe(403);
    const priced = await owner.put(`/api/admin/orders/${orderId}/pricing`).send({ orderPriceSar: '٣٥٠', sarRate: '13', itemsCount: 2 });
    expect(priced.body.order.payment).toMatchObject({ orderPriceSar: 350, sarRate: 13 });

    // Not bought on SHEIN yet: the warehouse can't receive it, and only the GSH team can buy it.
    expect((await warehouse.post(`/api/admin/orders/${orderId}/status`).send({ status: 'in_warehouse' })).status).toBe(409);
    expect((await orderInGsh(warehouse, [orderId])).status).toBe(403);
    const gsh = await orderInGsh(buyer, [orderId]);
    expect(gsh.status).toBe(201);

    // its bag comes first: a tracking number, then Saudi Arabia — only then can it enter the warehouse
    const early = await warehouse.post(`/api/admin/orders/${orderId}/status`).send({ status: 'in_warehouse' });
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('SAUDI_FIRST');
    await gshToSaudi(owner, gsh.body.batch.id);
    expect((await warehouse.post(`/api/admin/orders/${orderId}/status`).send({ status: 'in_warehouse' })).status).toBe(200);

    // Shipping cannot sort.
    expect((await shipping.post(`/api/admin/orders/${orderId}/sort`)).status).toBe(403);

    const sorted = await warehouse
      .post(`/api/admin/orders/${orderId}/sort`)
      .field('note', 'كل القطع وصلت سليمة')
      .attach('photos', PNG, { filename: '1.png', contentType: 'image/png' })
      .attach('photos', PNG, { filename: '2.png', contentType: 'image/png' });
    expect(sorted.status).toBe(200);
    expect(sorted.body.order.status).toBe('sorted');
    expect(sorted.body.order.photos).toHaveLength(2);

    expect((await shipping.post(`/api/admin/orders/${orderId}/status`).send({ status: 'shipping' })).status).toBe(200);
    const delivered = await shipping.post(`/api/admin/orders/${orderId}/status`).send({ status: 'delivered' });
    expect(delivered.status).toBe(200);

    // What the customer sees: the full journey + photos, but no internal money or staff names.
    const { body } = await customer.get(`/api/orders/${orderId}`);
    expect(body.order.status).toBe('delivered');
    expect(body.order.timeline.map((e) => e.status)).toEqual([ // the team's GSH step stays with the team
      'pending',
      'payment_verified',
      'in_warehouse',
      'sorted',
      'shipping',
      'delivered',
    ]);
    expect(body.order.photos).toHaveLength(2);
    expect(body.order.payment).toBeUndefined();
    expect(JSON.stringify(body)).not.toMatch(/receivedAmount|orderPriceSar|ordered|GSH/);
  });

  it('refuses steps that skip the order flow', async () => {
    const { orderId } = await customerWithOrder();
    const owner = await adminClient(['owner']);
    const res = await owner.post(`/api/admin/orders/${orderId}/status`).send({ status: 'shipping' });
    expect(res.status).toBe(409);
  });

  it('applies a step only once when two admins click at the same time', async () => {
    const { orderId } = await customerWithOrder();
    const a = await adminClient(['accountant'], 'acc-a');
    const b = await adminClient(['accountant'], 'acc-b');

    const results = await Promise.all([
      a.post(`/api/admin/orders/${orderId}/verify-payment`).send({ receivedAmount: 100 }),
      b.post(`/api/admin/orders/${orderId}/verify-payment`).send({ receivedAmount: 100 }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('hides receipts and money from roles without finance access', async () => {
    const { orderId } = await customerWithOrder();
    const warehouse = await adminClient(['warehouse']);
    const accountant = await adminClient(['accountant']);

    const forWarehouse = await warehouse.get(`/api/admin/orders/${orderId}`);
    expect(forWarehouse.status).toBe(200);
    expect(forWarehouse.body.order.receipt).toBeNull();
    expect(forWarehouse.body.order.payment).toBeNull();
    expect(forWarehouse.body.order.customer.phone).toBe('+201012345678');

    const forAccountant = await accountant.get(`/api/admin/orders/${orderId}`);
    expect(forAccountant.body.order.receipt.url).toContain('https://');
  });

  it('rejects a payment with a reason the customer can read', async () => {
    const { customer, orderId } = await customerWithOrder();
    const accountant = await adminClient(['accountant']);

    const res = await accountant.post(`/api/admin/orders/${orderId}/reject`).send({ reason: 'المبلغ موصلش لحد دلوقتي' });
    expect(res.status).toBe(200);

    const { body } = await customer.get(`/api/orders/${orderId}`);
    expect(body.order.status).toBe('rejected');
    expect(body.order.rejectionReason).toBe('المبلغ موصلش لحد دلوقتي');
  });

  it('finds orders by customer phone, name or order code', async () => {
    const { orderId } = await customerWithOrder();
    const warehouse = await adminClient(['warehouse']);
    const { body: detail } = await warehouse.get(`/api/admin/orders/${orderId}`);

    for (const q of ['0101234', 'mona', detail.order.code.toLowerCase(), '01012345678']) {
      const res = await warehouse.get(`/api/admin/orders?q=${encodeURIComponent(q)}`);
      expect(res.body.items.map((o) => o.id), `search "${q}"`).toEqual([orderId]);
    }
    expect((await warehouse.get('/api/admin/orders?q=nobody')).body.items).toHaveLength(0);
    expect((await warehouse.get('/api/admin/orders?status=pending')).body.total).toBe(1);
    expect((await warehouse.get('/api/admin/orders/summary')).body.counts.pending).toBe(1);
  });

  it('shows money stats to the owner only', async () => {
    const { orderId } = await customerWithOrder();
    const owner = await adminClient(['owner']);
    const accountant = await adminClient(['accountant']);

    await accountant.post(`/api/admin/orders/${orderId}/verify-payment`).send({ receivedAmount: 2000 });
    await owner.put(`/api/admin/orders/${orderId}/pricing`).send({ orderPriceSar: 450.5, sarRate: 13, itemsCount: 5 });

    expect((await accountant.get('/api/admin/stats/overview')).status).toBe(403);
    const res = await owner.get('/api/admin/stats/overview?days=7');
    expect(res.status).toBe(200);
    expect(res.body.finance.allTime).toEqual({ received: 2000, priceSar: 450.5, orders: 1, missingPrice: 0 });
    expect(res.body.finance.period.received).toBe(2000);
    expect(res.body.daily).toHaveLength(7);
    expect(res.body.counts).toMatchObject({ payment_verified: 0, priced: 1 }); // saving the pricing moved it on
  });

  it('manages the team and always keeps at least one owner', async () => {
    const owner = await adminClient(['owner'], 'boss');
    const created = await owner.post('/api/admin/team').send({
      name: 'Ahmed Sorter',
      username: 'Ahmed.Sorter',
      password: 'sorter-123',
      roles: ['warehouse', 'shipping'],
    });
    expect(created.status).toBe(201);
    expect(created.body.admin).toMatchObject({ username: 'ahmed.sorter', roles: ['warehouse', 'shipping'] });

    const team = await owner.get('/api/admin/team');
    const me = team.body.items.find((a) => a.username === 'boss');
    expect((await owner.patch(`/api/admin/team/${me.id}`).send({ roles: ['accountant'] })).status).toBe(400);

    const sorter = client();
    expect((await sorter.post('/api/admin/auth/login').send({ username: 'ahmed.sorter', password: 'sorter-123' })).status).toBe(200);
    expect((await sorter.get('/api/admin/team')).status).toBe(403);

    // Disabling an admin signs them out immediately.
    await owner.patch(`/api/admin/team/${created.body.admin.id}`).send({ isActive: false });
    expect(await sessionUser(sorter, '/api/admin/auth/me')).toBeNull();
    expect((await sorter.get('/api/admin/orders')).status).toBe(401);
  });

  it('lets the owner reset a customer password and disable accounts', async () => {
    const { customer } = await customerWithOrder();
    const owner = await adminClient(['owner']);
    const warehouse = await adminClient(['warehouse']);

    const list = await owner.get('/api/admin/customers?q=mona');
    expect(list.body.items[0]).toMatchObject({ name: 'Mona Ali', ordersCount: 1 });
    const { id } = list.body.items[0];

    expect((await warehouse.post(`/api/admin/customers/${id}/reset-password`)).status).toBe(403);

    const reset = await owner.post(`/api/admin/customers/${id}/reset-password`);
    expect(reset.status).toBe(200);
    expect(await sessionUser(customer)).toBeNull(); // old sessions revoked

    const login = await client().post('/api/auth/login').send({ phone: '01012345678', password: reset.body.temporaryPassword });
    expect(login.status).toBe(200);

    await owner.patch(`/api/admin/customers/${id}`).send({ isActive: false });
    const blocked = await client().post('/api/auth/login').send({ phone: '01012345678', password: reset.body.temporaryPassword });
    expect(blocked.status).toBe(403);
  });
});
