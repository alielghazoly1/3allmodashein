import { describe, expect, it } from 'vitest';
import { uploadImage } from '../src/services/storage.js';
import { Order } from '../src/models/Order.js';
import { PNG, SHEIN_LINK, client, createOrder, registerCustomer } from './helpers.js';

async function signedInCustomer(phone = '01012345678') {
  const c = client();
  await registerCustomer(c, { phone });
  return c;
}

describe('customer orders', () => {
  it('creates an order from a receipt + SHEIN links (normalized and de-duplicated)', async () => {
    const c = await signedInCustomer();
    const res = await createOrder(c, {
      links: ['ar.shein.com/Floral-Dress-p-12345678.html', SHEIN_LINK, 'https://onelink.shein.com/14/abc'],
      note: '<b>مقاس M</b> لو سمحت',
    });

    expect(res.status).toBe(201);
    const { order } = res.body;
    expect(order.code).toMatch(/^3M-[2-9A-HJ-NP-Z]{6}$/);
    expect(order.status).toBe('pending');
    expect(order.links).toEqual([SHEIN_LINK, 'https://onelink.shein.com/14/abc']);
    expect(order.note).toBe('مقاس M لو سمحت');
    expect(order.timeline).toHaveLength(1);
    expect(order.receipt.url).toContain('https://');
    expect(uploadImage).toHaveBeenCalledOnce();
  });

  it.each([
    ['javascript:alert(document.cookie)'],
    ['https://evil.com/shein.com'],
    ['https://shein.com.evil.io/p'],
    ['https://user:pass@ar.shein.com/x'],
    ['https://ar.shein.com/"><script>alert(1)</script>'],
  ])('rejects the link %s', async (link) => {
    const c = await signedInCustomer();
    const res = await createOrder(c, { links: [link] });
    expect(res.status).toBe(422);
    expect(uploadImage).not.toHaveBeenCalled();
  });

  it('rejects a fake image (a script renamed to .png)', async () => {
    const c = await signedInCustomer();
    const res = await c
      .post('/api/orders')
      .field('links', JSON.stringify([SHEIN_LINK]))
      .attach('receipt', Buffer.from('<?php system($_GET["c"]); ?>'), { filename: 'receipt.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(uploadImage).not.toHaveBeenCalled();
  });

  it('requires the receipt image', async () => {
    const c = await signedInCustomer();
    const res = await c.post('/api/orders').field('links', JSON.stringify([SHEIN_LINK]));
    expect(res.status).toBe(400);
  });

  it('never exposes another customer’s order', async () => {
    const mona = await signedInCustomer('01012345678');
    const { body } = await createOrder(mona);

    const sara = await signedInCustomer('01112345678');
    expect((await sara.get(`/api/orders/${body.order.id}`)).status).toBe(404);
    expect((await sara.get('/api/orders')).body.items).toHaveLength(0);
    expect((await mona.get('/api/orders')).body.items).toHaveLength(1);
  });

  it('lets a customer have many orders under review, with an anti-spam ceiling', async () => {
    const c = await signedInCustomer();
    for (let i = 0; i < 20; i += 1) expect((await createOrder(c)).status).toBe(201);
    const blocked = await createOrder(c);
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('PENDING_LIMIT');
  });

  it('shows each customer their own orders with counts per tab', async () => {
    const c = await signedInCustomer();
    const ids = [];
    for (let i = 0; i < 4; i += 1) ids.push((await createOrder(c)).body.order.id);
    await Order.updateOne({ _id: ids[0] }, { status: 'delivered' });
    await Order.updateOne({ _id: ids[1] }, { status: 'rejected' });

    const all = await c.get('/api/orders');
    expect(all.body.counts).toEqual({ all: 4, active: 2, delivered: 1, rejected: 1 });
    expect((await c.get('/api/orders?scope=active')).body.items).toHaveLength(2);
    expect((await c.get('/api/orders?scope=delivered')).body.items.map((o) => o.id)).toEqual([ids[0]]);
    expect((await c.get('/api/orders?scope=nonsense')).body.items).toHaveLength(4); // invalid tab → all
  });

  it('lets the customer upload a new receipt after a rejection', async () => {
    const c = await signedInCustomer();
    const { body } = await createOrder(c);
    await Order.updateOne({ _id: body.order.id }, { status: 'rejected', 'payment.rejectionReason': 'الصورة مش واضحة' });

    const rejected = await c.get(`/api/orders/${body.order.id}`);
    expect(rejected.body.order.rejectionReason).toBe('الصورة مش واضحة');

    const res = await c
      .post(`/api/orders/${body.order.id}/receipt`)
      .attach('receipt', PNG, { filename: 'new.png', contentType: 'image/png' });
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('pending');
    expect(res.body.order.rejectionReason).toBeNull();

    const stored = await Order.findById(body.order.id).lean();
    expect(stored.previousReceipts).toHaveLength(1);
  });
});
