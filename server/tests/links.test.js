import { describe, expect, it } from 'vitest';
import { adminClient, client, createOrder, registerCustomer } from './helpers.js';

const BAG = 'https://onelink.shein.com/14/bag-abc123';
const PRODUCT = 'https://ar.shein.com/Floral-Dress-p-12345678.html';
const inside = (n) => `https://ar.shein.com/Item-${n}-p-9000000${n}.html`;

async function orderWithBag() {
  const customer = client();
  await registerCustomer(customer);
  const { body } = await createOrder(customer, { links: [BAG, PRODUCT] });
  return { customer, order: body.order };
}

describe('splitting a bag link into its products', () => {
  it('the payment reviewer breaks a bag into products — with quantity and size — and the customer never sees it', async () => {
    const { customer, order } = await orderWithBag();
    const accountant = await adminClient(['accountant'], 'mariam', 'Mariam Accountant');
    const sorter = await adminClient(['warehouse'], 'omar', 'Omar Sorter');

    const split = await accountant.put(`/api/admin/orders/${order.id}/links/0/split`).send({
      products: [{ link: inside(1), qty: '٢', note: 'مقاس M — أسود' }, { link: inside(2) }, { link: 'ar.shein.com/Item-3-p-90000003.html', qty: 1 }],
    });
    expect(split.status).toBe(200);
    expect(split.body.order.links).toEqual([BAG, PRODUCT]); // the customer's links are untouched
    expect(split.body.order.linkSplits).toEqual([
      {
        index: 0,
        source: BAG,
        products: [
          { link: inside(1), qty: 2, note: 'مقاس M — أسود' },
          { link: inside(2), qty: 1, note: '' },
          { link: inside(3), qty: 1, note: '' },
        ],
        by: 'Mariam Accountant',
        at: expect.any(String),
      },
    ]);
    expect(split.body.activity[0]).toMatchObject({
      action: 'order.link_split',
      actor: { name: 'Mariam Accountant' },
      details: { link: 1, products: 3, pieces: 4 },
    });

    // the whole team sees it (the sorter checks the products when the package arrives)…
    expect((await sorter.get(`/api/admin/orders/${order.id}`)).body.order.linkSplits[0].products).toHaveLength(3);
    // …but only the payment reviewer can change it
    expect((await sorter.put(`/api/admin/orders/${order.id}/links/0/split`).send({ products: [{ link: inside(1) }] })).status).toBe(403);
    expect((await sorter.delete(`/api/admin/orders/${order.id}/links/0/split`)).status).toBe(403);

    // the customer still sees exactly what they sent
    const mine = (await customer.get(`/api/orders/${order.id}`)).body;
    expect(mine.order.links).toEqual([BAG, PRODUCT]);
    expect(JSON.stringify(mine)).not.toMatch(/linkSplits|Item-1|مقاس M/);

    // editing replaces the breakdown (never duplicates it)
    const edited = await accountant.put(`/api/admin/orders/${order.id}/links/0/split`).send({ products: [{ link: inside(4), qty: 3 }] });
    expect(edited.body.order.linkSplits).toHaveLength(1);
    expect(edited.body.order.linkSplits[0].products).toEqual([{ link: inside(4), qty: 3, note: '' }]);
    expect(edited.body.activity[0].details).toMatchObject({ products: 1, pieces: 3, edited: true });

    // a second link can be split independently
    await accountant.put(`/api/admin/orders/${order.id}/links/1/split`).send({ products: [{ link: inside(5) }] });
    const both = (await accountant.get(`/api/admin/orders/${order.id}`)).body.order.linkSplits;
    expect(both.map((s) => [s.index, s.products.length])).toEqual([
      [0, 1],
      [1, 1],
    ]);

    // undo → back to the customer's original link
    const undone = await accountant.delete(`/api/admin/orders/${order.id}/links/0/split`);
    expect(undone.status).toBe(200);
    expect(undone.body.order.linkSplits.map((s) => s.index)).toEqual([1]);
    expect(undone.body.activity[0]).toMatchObject({ action: 'order.link_unsplit', actor: { name: 'Mariam Accountant' } });
    expect((await accountant.delete(`/api/admin/orders/${order.id}/links/0/split`)).status).toBe(404);
  });

  it('explains every invalid product, row by row', async () => {
    const { order } = await orderWithBag();
    const owner = await adminClient(['owner']);
    const url = `/api/admin/orders/${order.id}/links/0/split`;

    const bad = await owner.put(url).send({
      products: [{ link: inside(1) }, { link: 'https://evil.com/p-1.html' }, { link: inside(1) }, { link: inside(2), qty: 500 }],
    });
    expect(bad.status).toBe(422);
    expect(bad.body.errors.map((e) => e.field).sort()).toEqual(['products.1.link', 'products.2.link', 'products.3.qty']);
    expect(bad.body.errors.find((e) => e.field === 'products.2.link').message).toMatch(/متكرر/);

    expect((await owner.put(url).send({ products: [] })).status).toBe(422);
    expect((await owner.put(`/api/admin/orders/${order.id}/links/7/split`).send({ products: [{ link: inside(1) }] })).status).toBe(404);
    expect((await owner.put(`/api/admin/orders/${order.id}/links/-1/split`).send({ products: [{ link: inside(1) }] })).status).toBe(422);
    expect((await owner.put('/api/admin/orders/aaaaaaaaaaaaaaaaaaaaaaaa/links/0/split').send({ products: [{ link: inside(1) }] })).status).toBe(404);
  });
});
