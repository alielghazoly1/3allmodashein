import { describe, expect, it } from 'vitest';
import { adminClient, client, createOrder, registerCustomer } from './helpers.js';

describe('confirming a payment — the riyal rate, the deposit and what is left on delivery', () => {
  it('works the balance out of the three numbers, shows the customer what is left, and logs every change', async () => {
    const customer = client();
    await registerCustomer(customer);
    const { order } = (await createOrder(customer)).body;
    const accountant = await adminClient(['accountant'], 'mariam', 'Mariam');
    const sorter = await adminClient(['warehouse'], 'omar');
    const owner = await adminClient(['owner'], 'boss');
    await owner.patch('/api/admin/shein/rate').send({ sarRate: 13 });

    // the rates to offer: the owner's, nothing used yet — only for the payment reviewers
    expect((await accountant.get('/api/admin/orders/sar-rates')).body).toEqual({ current: 13, recent: [] });
    expect((await sorter.get('/api/admin/orders/sar-rates')).status).toBe(403);

    // a price without its rate is refused
    const noRate = await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1500, orderPriceSar: 250 });
    expect(noRate.status).toBe(422);

    // before the check the customer sees no balance
    expect((await customer.get(`/api/orders/${order.id}`)).body.order.balance).toBeNull();

    const verified = await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: '١٥٠٠', orderPriceSar: '250', sarRate: '١٣٫٥' });
    expect(verified.status).toBe(200);
    expect(verified.body.order.payment).toMatchObject({
      receivedAmount: 1500,
      orderPriceSar: 250,
      sarRate: 13.5,
      balance: { total: 3375, paid: 1500, depositPercent: 44, remaining: 1875, extra: 0 },
    });
    expect(verified.body.activity[0].details).toMatchObject({ receivedAmount: 1500, orderPriceSar: 250, sarRate: 13.5 });

    // the customer: what they paid, the total and what is left on delivery — never the riyal price nor the rate
    const mine = (await customer.get(`/api/orders/${order.id}`)).body.order;
    expect(mine.balance).toEqual({ paid: 1500, total: 3375, remaining: 1875 });
    expect(JSON.stringify(mine)).not.toContain('13.5');
    expect(mine.payment).toBeUndefined();

    // the sorting team never sees money
    expect((await sorter.get(`/api/admin/orders/${order.id}`)).body.order.payment).toBeNull();

    // a new rate corrects every figure; only what changed is logged
    const corrected = await accountant.patch(`/api/admin/orders/${order.id}/payment`).send({ receivedAmount: '1500', orderPriceSar: '250', sarRate: '14' });
    expect(corrected.body.order.payment.balance).toMatchObject({ total: 3500, remaining: 2000 });
    expect(corrected.body.activity[0]).toMatchObject({ action: 'order.payment_updated', details: { sarRate: { from: 13.5, to: 14 } } });
    expect(corrected.body.activity[0].details.receivedAmount).toBeUndefined();
    expect((await customer.get(`/api/orders/${order.id}`)).body.order.balance.remaining).toBe(2000);

    // the rate used is offered next time
    expect((await accountant.get('/api/admin/orders/sar-rates')).body).toEqual({ current: 13, recent: [14] });
  });
});
