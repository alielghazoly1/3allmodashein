import { describe, expect, it } from 'vitest';
import { adminClient, client, createOrder, registerCustomer } from './helpers.js';

/** An order, and the people around it: the payment reviewer, «مسؤول التسعير», the GSH buyer, the sorting team. */
async function team() {
  const customer = client();
  await registerCustomer(customer);
  const { order } = (await createOrder(customer)).body;
  const accountant = await adminClient(['accountant'], 'mariam', 'Mariam');
  const pricer = await adminClient(['splitter'], 'salma', 'Salma Pricing');
  const buyer = await adminClient(['purchasing'], 'ahmed', 'Ahmed Buyer');
  const sorter = await adminClient(['warehouse'], 'omar');
  const owner = await adminClient(['owner'], 'boss');
  return { customer, order, accountant, pricer, buyer, sorter, owner };
}

describe('the money of an order — two people, two steps', () => {
  it('the payment reviewer writes the amount; «مسؤول التسعير» the price and its rate; the balance follows', async () => {
    const { customer, order, accountant, pricer, buyer, sorter, owner } = await team();
    await owner.patch('/api/admin/shein/rate').send({ sarRate: 13 });
    const pricing = `/api/admin/orders/${order.id}/pricing`;

    // the payment reviewer: the amount only
    expect((await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1500, orderPriceSar: 250 })).status).toBe(422);
    const verified = await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: '١٥٠٠' });
    expect(verified.body.order.payment).toMatchObject({ receivedAmount: 1500, orderPriceSar: null, sarRate: null, balance: null });
    expect((await accountant.put(pricing).send({ orderPriceSar: 250, sarRate: 13.5, itemsCount: 3 })).status).toBe(403);
    expect((await accountant.patch(`/api/admin/orders/${order.id}/payment`).send({ sarRate: 14 })).status).toBe(422);

    // the rates to offer: for whoever prices — the owner's, nothing used yet
    expect((await pricer.get('/api/admin/orders/sar-rates')).body).toEqual({
      current: 13,
      recent: [],
      depositPlans: { plans: [], updatedBy: null, updatedAt: null },
    });
    expect((await accountant.get('/api/admin/orders/sar-rates')).status).toBe(403);

    // «مسؤول التسعير» sees the payment (photo, amount) to price the order — and prices it
    const seen = (await pricer.get(`/api/admin/orders/${order.id}`)).body.order;
    expect(seen.receipt).toMatchObject({ thumbUrl: expect.any(String) });
    expect(seen.payment).toMatchObject({ receivedAmount: 1500 });
    expect((await pricer.put(pricing).send({ orderPriceSar: '250' })).status).toBe(422);
    const priced = await pricer.put(pricing).send({ orderPriceSar: '٢٥٠', sarRate: '١٣٫٥', itemsCount: '٣' });
    expect(priced.status).toBe(200);
    expect(priced.body.order.payment).toMatchObject({
      orderPriceSar: 250,
      sarRate: 13.5,
      balance: { total: 3375, paid: 1500, depositPercent: 44, remaining: 1875, extra: 0 },
    });
    expect(priced.body.activity[0]).toMatchObject({
      action: 'order.priced',
      actor: { name: 'Salma Pricing' },
      details: { orderPriceSar: { from: null, to: 250 }, sarRate: { from: null, to: 13.5 }, itemsCount: { from: null, to: 3 } },
    });

    // a new rate corrects every figure; only what changed is logged
    const corrected = await pricer.put(pricing).send({ orderPriceSar: '250', sarRate: '14', itemsCount: 3 });
    expect(corrected.body.order.payment.balance).toMatchObject({ total: 3500, remaining: 2000 });
    expect(corrected.body.activity[0].details).toEqual({ sarRate: { from: 13.5, to: 14 } });
    expect((await pricer.get('/api/admin/orders/sar-rates')).body).toMatchObject({ current: 13, recent: [14] });

    // the customer: what they paid, the total and what is left on delivery — never the riyal price nor the rate
    const mine = (await customer.get(`/api/orders/${order.id}`)).body.order;
    expect(mine.balance).toEqual({ paid: 1500, total: 3500, remaining: 2000 });
    expect(mine.payment).toBeUndefined();
    expect(JSON.stringify(mine)).not.toMatch(/sarRate|orderPriceSar/);

    // the GSH buyer and the sorting team see no money
    for (const other of [buyer, sorter]) {
      const theirs = (await other.get(`/api/admin/orders/${order.id}`)).body.order;
      expect(theirs.payment).toBeNull();
      expect(theirs.receipt).toBeNull();
    }
  });
});

describe('who did what before the order is bought — the money, then the pricing', () => {
  it('the payment reviewer confirms the money, «مسؤول التسعير» prices it — their names on the order, no split', async () => {
    const { order, accountant, pricer, buyer, sorter } = await team();

    const verified = await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1500 });
    expect(verified.body.order).toMatchObject({ paymentCheck: { by: 'Mariam' }, pricing: null, readyToBuy: false, itemsCount: null });
    expect(verified.body.order.products).toBeUndefined();

    // the GSH buyer and the payment reviewer don't price
    for (const other of [buyer, accountant]) {
      expect((await other.put(`/api/admin/orders/${order.id}/pricing`).send({ orderPriceSar: 250, sarRate: 13.5, itemsCount: 3 })).status).toBe(403);
    }
    const priced = await pricer.put(`/api/admin/orders/${order.id}/pricing`).send({ orderPriceSar: 250, sarRate: 13.5, itemsCount: 3 });
    expect(priced.body.order).toMatchObject({ pricing: { by: 'Salma Pricing' }, readyToBuy: true, itemsCount: 3 });

    // the product split is gone, its routes too
    expect((await pricer.put(`/api/admin/orders/${order.id}/products`).send({ rev: 0, products: [] })).status).toBe(404);
    expect((await pricer.post(`/api/admin/orders/${order.id}/split/confirm`).send({ rev: 1 })).status).toBe(404);
    expect((await pricer.post('/api/admin/uploads').send({ purpose: 'product' })).status).toBe(404);

    // the whole team sees who did each step and how many products — never the amounts
    const seen = (await sorter.get(`/api/admin/orders/${order.id}`)).body.order;
    expect(seen).toMatchObject({ paymentCheck: { by: 'Mariam' }, pricing: { by: 'Salma Pricing' }, readyToBuy: true, itemsCount: 3, payment: null });
  });
});

describe('«خطط الديبوزيت» — paying more first buys a better rate', () => {
  it('«مسؤول التسعير» writes the plans; they come with the rates offered while pricing — and an order keeps its rate', async () => {
    const { order, accountant, pricer, buyer, owner } = await team();
    const url = '/api/admin/orders/deposit-plans';

    // not the payment reviewer's, nor the GSH buyer's
    expect((await accountant.put(url).send({ plans: [{ percent: 50, rate: 14 }] })).status).toBe(403);
    expect((await buyer.put(url).send({ plans: [{ percent: 50, rate: 14 }] })).status).toBe(403);
    expect((await buyer.get('/api/admin/orders/sar-rates')).status).toBe(403);
    expect((await pricer.get('/api/admin/orders/sar-rates')).body.depositPlans).toEqual({ plans: [], updatedBy: null, updatedAt: null });

    // each percent once — the field that is wrong is named
    const twice = await pricer.put(url).send({ plans: [{ percent: 50, rate: 14 }, { percent: '50', rate: 13 }] });
    expect(twice.status).toBe(422);
    expect(twice.body.errors).toEqual([{ field: 'plans.1.percent', message: 'نسبة 50% مكتوبة مرتين' }]);

    const saved = await pricer.put(url).send({ plans: [{ percent: '٧٥', rate: '١٣' }, { percent: 50, rate: 14 }] });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({
      plans: [
        { percent: 50, rate: 14 },
        { percent: 75, rate: 13 },
      ],
      updatedBy: 'Salma Pricing',
      updatedAt: expect.any(String),
    });
    expect((await owner.get('/api/admin/orders/sar-rates')).body.depositPlans.plans).toHaveLength(2);

    // logged with what the plans are now — for whoever sees money
    const log = (await owner.get('/api/admin/activity')).body.items.filter((entry) => entry.action === 'settings.updated');
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ actor: { name: 'Salma Pricing' }, details: { changed: ['depositPlans'], plans: ['50% → 14', '75% → 13'] } });
    // the same list again: nothing saved, nothing logged
    await pricer.put(url).send({ plans: [{ percent: 50, rate: 14 }, { percent: 75, rate: 13 }] });
    expect((await owner.get('/api/admin/activity')).body.items.filter((entry) => entry.action === 'settings.updated')).toHaveLength(1);

    // an order priced with a plan's rate keeps it when the plan changes
    await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1000 });
    const priced = await pricer.put(`/api/admin/orders/${order.id}/pricing`).send({ orderPriceSar: 100, sarRate: 13, itemsCount: 2 });
    expect(priced.body.order.payment.balance).toMatchObject({ total: 1300, paid: 1000, depositPercent: 77, remaining: 300 });
    await pricer.put(url).send({ plans: [{ percent: 75, rate: 12.5 }] });
    expect((await pricer.get(`/api/admin/orders/${order.id}`)).body.order.payment).toMatchObject({ sarRate: 13, balance: { total: 1300 } });

    // all of them removed: the rates are typed again
    expect((await owner.put(url).send({ plans: [] })).body.plans).toEqual([]);
  });
});
