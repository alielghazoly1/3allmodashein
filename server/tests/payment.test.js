import { describe, expect, it } from 'vitest';
import { adminClient, client, createOrder, registerCustomer } from './helpers.js';

const LINK = 'https://ar.shein.com/A-p-11112222.html';

/** An order, and the people around it: the payment reviewer, «مسؤول التقسيم», the GSH buyer, the sorting team. */
async function team() {
  const customer = client();
  await registerCustomer(customer);
  const { order } = (await createOrder(customer)).body;
  const accountant = await adminClient(['accountant'], 'mariam', 'Mariam');
  const splitter = await adminClient(['splitter'], 'salma', 'Salma Splitter');
  const buyer = await adminClient(['purchasing'], 'ahmed', 'Ahmed Buyer');
  const sorter = await adminClient(['warehouse'], 'omar');
  const owner = await adminClient(['owner'], 'boss');
  return { customer, order, accountant, splitter, buyer, sorter, owner };
}

describe('the money of an order — two people, two steps', () => {
  it('the payment reviewer writes the amount; «مسؤول التقسيم» the price and its rate; the balance follows', async () => {
    const { customer, order, accountant, splitter, buyer, sorter, owner } = await team();
    await owner.patch('/api/admin/shein/rate').send({ sarRate: 13 });
    const pricing = `/api/admin/orders/${order.id}/pricing`;

    // the payment reviewer: the amount only
    expect((await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1500, orderPriceSar: 250 })).status).toBe(422);
    const verified = await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: '١٥٠٠' });
    expect(verified.body.order.payment).toMatchObject({ receivedAmount: 1500, orderPriceSar: null, sarRate: null, balance: null });
    expect((await accountant.put(pricing).send({ orderPriceSar: 250, sarRate: 13.5 })).status).toBe(403);
    expect((await accountant.patch(`/api/admin/orders/${order.id}/payment`).send({ sarRate: 14 })).status).toBe(422);

    // the rates to offer: for whoever prices — the owner's, nothing used yet
    expect((await splitter.get('/api/admin/orders/sar-rates')).body).toEqual({ current: 13, recent: [] });
    expect((await accountant.get('/api/admin/orders/sar-rates')).status).toBe(403);

    // «مسؤول التقسيم» sees the payment (photo, amount) to price the order — and prices it
    const seen = (await splitter.get(`/api/admin/orders/${order.id}`)).body.order;
    expect(seen.receipt).toMatchObject({ thumbUrl: expect.any(String) });
    expect(seen.payment).toMatchObject({ receivedAmount: 1500 });
    expect((await splitter.put(pricing).send({ orderPriceSar: '250' })).status).toBe(422);
    const priced = await splitter.put(pricing).send({ orderPriceSar: '٢٥٠', sarRate: '١٣٫٥' });
    expect(priced.status).toBe(200);
    expect(priced.body.order.payment).toMatchObject({
      orderPriceSar: 250,
      sarRate: 13.5,
      balance: { total: 3375, paid: 1500, depositPercent: 44, remaining: 1875, extra: 0 },
    });
    expect(priced.body.activity[0]).toMatchObject({
      action: 'order.priced',
      actor: { name: 'Salma Splitter' },
      details: { orderPriceSar: { from: null, to: 250 }, sarRate: { from: null, to: 13.5 } },
    });

    // a new rate corrects every figure; only what changed is logged
    const corrected = await splitter.put(pricing).send({ orderPriceSar: '250', sarRate: '14' });
    expect(corrected.body.order.payment.balance).toMatchObject({ total: 3500, remaining: 2000 });
    expect(corrected.body.activity[0].details).toEqual({ sarRate: { from: 13.5, to: 14 } });
    expect((await splitter.get('/api/admin/orders/sar-rates')).body).toEqual({ current: 13, recent: [14] });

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

describe('«تأكيد التقسيم» — its own step, apart from confirming the money', () => {
  it('«مسؤول التقسيم» splits, prices and confirms; both confirmations show with their names', async () => {
    const { order, accountant, splitter, buyer, owner } = await team();
    const url = `/api/admin/orders/${order.id}/split/confirm`;

    expect((await splitter.post(url).send({ rev: 0 })).body.code).toBe('SPLIT_EMPTY');
    await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1500 });
    const split = await splitter.put(`/api/admin/orders/${order.id}/products`).send({ rev: 0, products: [{ link: LINK, qty: 2 }] });
    const rev = split.body.order.productsRev;
    expect(split.body.order.paymentCheck).toMatchObject({ by: 'Mariam' });

    // only the splitter (and the owner) — never the payment reviewer nor the GSH buyer
    expect((await accountant.post(url).send({ rev })).status).toBe(403);
    expect((await buyer.post(url).send({ rev })).status).toBe(403);
    // not before the order is priced
    expect((await splitter.post(url).send({ rev })).body.code).toBe('SPLIT_UNPRICED');
    await splitter.put(`/api/admin/orders/${order.id}/pricing`).send({ orderPriceSar: 250, sarRate: 13.5 });
    expect((await splitter.post(url).send({ rev: rev + 1 })).body.code).toBe('PRODUCTS_CHANGED');

    const confirmed = await splitter.post(url).send({ rev });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.order.split).toMatchObject({ by: 'Salma Splitter', edited: false });
    expect(confirmed.body.activity[0]).toMatchObject({ action: 'order.split_confirmed', details: { products: 1, pieces: 2 } });
    expect((await buyer.get('/api/admin/orders?status=payment_verified')).body.items[0].splitConfirmed).toBe(true);

    // saved again after: still confirmed, marked as edited — confirming again clears it
    const edited = await splitter.put(`/api/admin/orders/${order.id}/products`).send({ rev, products: [{ link: LINK, qty: 3 }] });
    expect(edited.body.order.split.edited).toBe(true);
    expect((await owner.post(url).send({ rev: edited.body.order.productsRev })).body.order.split).toMatchObject({ edited: false });

    // taken back
    const undone = await splitter.delete(url);
    expect(undone.body.order.split).toBeNull();
    expect(undone.body.activity[0].action).toBe('order.split_unconfirmed');
  });
});
