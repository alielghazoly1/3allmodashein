import { describe, expect, it, vi } from 'vitest';
import { VISUAL } from '@3allmoda/shared';
import { Order } from '../src/models/Order.js';
import { PhotoVector } from '../src/models/PhotoVector.js';
import { SHEIN_LINK, adminClient, client, createOrder, gshToSaudi, orderInGsh, registerCustomer, uploadOrderFile } from './helpers.js';

const DESK = '/api/admin/sorting';

/** The model itself is replaced (81 MB): a photo's «fingerprint» is whatever the test says. The real one: tests/visual.test.js. */
const model = vi.hoisted(() => ({ ready: async () => {}, read: async () => Buffer.alloc(0) }));
vi.mock('../src/services/visual/fingerprint.js', () => ({ ready: () => model.ready(), fingerprint: (file, mode) => model.read(file, mode) }));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/** Saves the fingerprints of photos straight away: { photo id → vector }. */
const keepVectors = (vectors) => PhotoVector.create(Object.entries(vectors).map(([photo, value]) => ({ _id: `${VISUAL.version}:${photo}`, photo, version: VISUAL.version, vector: value })));

/** Orders in our warehouse: `photos` — how many photos each customer sent. */
async function warehouse(photos, details = []) {
  const owner = await adminClient(['owner'], 'boss');
  const orders = [];
  for (const [index, count] of photos.entries()) {
    const customer = client();
    await registerCustomer(customer, { name: `عميلة ${'أبتثج'[index]}`, phone: `0101234567${index}` });
    const images = [];
    for (let i = 0; i < count; i += 1) images.push((await uploadOrderFile(customer, 'image')).body.upload.id);
    const { order } = (await createOrder(customer, { details: details[index] ?? `${SHEIN_LINK}\nمقاس M`, images })).body;
    await owner.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1000 });
    orders.push({ ...order, customerClient: customer });
  }
  const { batch } = (await orderInGsh(owner, orders.map((order) => order.id))).body;
  await gshToSaudi(owner, batch.id);
  await owner.post(`/api/admin/batches/${batch.id}/arrive`).send({});
  const sorter = await adminClient(['warehouse'], 'omar', 'Omar Sorting');
  return { owner, orders, batch, sorter };
}

/** A fingerprint pointing in one direction, with a little noise. */
function vector(seed, noise = 0) {
  const bytes = Buffer.alloc(VISUAL.dims);
  for (let i = 0; i < VISUAL.dims; i += 1) bytes.writeInt8(Math.round(60 * Math.sin((i + 1) * (seed + 1) * 1.7) + noise * Math.cos(i * 3.1)), i);
  return bytes;
}

describe('the sorting desk', () => {
  it('shows the photos of what is in the warehouse, marks each one found — by whom — and knows when an order is complete', async () => {
    const { owner, orders, sorter } = await warehouse([2, 1, 0]);
    expect((await sorter.get(`${DESK}/summary`)).body).toEqual({ orders: 3, photos: 3, found: 0, withoutPhotos: 1 });

    const list = (await sorter.get(DESK)).body;
    expect(list.items.map((order) => order.code)).toEqual(orders.map((order) => order.code)); // the oldest first
    expect(list.items[0]).toMatchObject({ customer: { name: 'عميلة أ' }, foundCount: 0, text: expect.stringContaining('مقاس M'), batch: { number: expect.any(String) } });
    expect(JSON.stringify(list)).not.toMatch(/receivedAmount|orderPriceSar|sarRate|itemsCount|balance|amount|receipt|010123/i); // never money

    const [first, second] = list.items[0].photos;
    const mark = (body, member = sorter) => member.put(`${DESK}/orders/${orders[0].id}/found`).send(body);
    const one = await mark({ photo: first.id, found: true });
    expect(one.body.order).toMatchObject({ foundCount: 1, photos: [{ id: first.id, found: { by: 'Omar Sorting' } }, { id: second.id, found: null }] });
    // again, and twice at once: still one mark
    await Promise.all([mark({ photo: first.id, found: true }), mark({ photo: second.id, found: true }), mark({ photo: second.id, found: true }, owner)]);
    const saved = await Order.findById(orders[0].id).lean();
    expect(saved.found.map((entry) => entry.photo).sort()).toEqual([first.id, second.id].sort());
    expect((await sorter.get(`${DESK}/orders/${orders[0].id}`)).body.order.foundCount).toBe(2);
    expect((await mark({ photo: second.id, found: false })).body.order.foundCount).toBe(1);
    expect((await sorter.get(`${DESK}/summary`)).body.found).toBe(1);

    // sorted (without a photo): off the desk, nothing more to mark
    await mark({ photo: second.id, found: true });
    const sorted = await sorter.post(`/api/admin/orders/${orders[0].id}/sort`);
    expect(sorted.body.order.status).toBe('sorted');
    expect((await mark({ photo: first.id, found: false })).status).toBe(409);
    expect((await sorter.get(DESK)).body.items).toHaveLength(2);
    expect((await orders[0].customerClient.get(`/api/orders/${orders[0].id}`)).body.order.found).toBeUndefined();
  });

  it('only the sorting team; only photos of the order; an edit that takes a photo out takes its mark', async () => {
    const { owner, orders, sorter } = await warehouse([2, 1]);
    for (const roles of [['support'], ['purchasing'], ['shipping'], ['accountant']]) {
      const member = await adminClient(roles, `x-${roles[0]}`);
      expect((await member.get(DESK)).status).toBe(403);
      expect((await member.post(`${DESK}/visual/search`).attach('piece', PNG, 'p.png')).status).toBe(403);
      expect((await member.post(`${DESK}/visual/prepare`)).status).toBe(403);
    }
    const [a, b] = (await sorter.get(DESK)).body.items;
    expect((await sorter.put(`${DESK}/orders/${a.id}/found`).send({ photo: b.photos[0].id, found: true })).body.code).toBe('PHOTO_GONE');
    expect((await sorter.put(`${DESK}/orders/${a.id}/found`).send({ photo: '$ne', found: true })).status).toBe(422);
    await sorter.put(`${DESK}/orders/${a.id}/found`).send({ photo: a.photos[0].id, found: true });
    const edited = await owner
      .put(`/api/admin/orders/${a.id}/request`)
      .field('details', a.text)
      .field('keep', JSON.stringify([a.photos[1].id]))
      .field('rev', '0');
    expect([edited.status, edited.body.message]).toEqual([200, undefined]);
    expect((await sorter.get(`${DESK}/orders/${a.id}`)).body.order).toMatchObject({ foundCount: 0, photos: [{ id: a.photos[1].id }] });
    expect((await Order.findById(orders[0].id).lean()).found).toEqual([]);
  });

  it('a scanned code finds its order, bag, product — or the same product of another customer', async () => {
    const { orders, batch, sorter } = await warehouse([1, 1, 1], ['https://ar.shein.com/A-p-11112222.html', 'https://ar.shein.com/B-p-33334444.html', `${SHEIN_LINK}\nكود SW2211335566`]);
    const scan = async (code) => (await sorter.get(`${DESK}/scan?code=${encodeURIComponent(code)}`)).body;
    const codes = async (code) => (await scan(code)).orders.map((order) => order.code);
    expect(await codes(orders[1].code)).toEqual([orders[1].code]);
    expect(await codes(batch.number)).toHaveLength(3);
    expect(await codes(`TRK-${batch.id.slice(-6)}`)).toHaveLength(3);
    expect(await codes('https://ar.shein.com/anything-p-33334444.html?x=1')).toEqual([orders[1].code]);
    expect(await codes('sw2211335566')).toEqual([orders[2].code]);
    expect(await codes('SW22113355')).toEqual([]); // a part of a number is another product
    expect(await codes('.*')).toEqual([]);
    expect(await codes('(((((')).toEqual([]);

    // an unknown sticker, scanned on a piece marked found: next time it leads to the photos that look like it
    const [a, b, c] = (await sorter.get(DESK)).body.items;
    await keepVectors({ [a.photos[0].id]: vector(1), [b.photos[0].id]: vector(1, 6), [c.photos[0].id]: vector(5) });
    expect(await scan('STICKER-998877')).toEqual({ orders: [], similar: [] });
    await sorter.put(`${DESK}/orders/${a.id}/found`).send({ photo: a.photos[0].id, found: true, code: 'sticker-998877' });
    const known = await scan('STICKER-998877');
    expect(known.orders.map((order) => order.id)).toEqual([a.id]);
    expect(known.similar.map((match) => match.id)).toEqual([b.photos[0].id]);
  });

  it('search by photo: each waiting photo is read once, and the closest photo still to find comes first', async () => {
    const { sorter } = await warehouse([2, 1]);
    const [a, b] = (await sorter.get(DESK)).body.items;
    const ids = [...a.photos, ...b.photos].map((photo) => photo.id);
    // what each customer's photo looks like; the second one can't be opened, the last is a tall screenshot (two parts)
    const looks = new Map([[ids[0], vector(1)], [ids[2], Buffer.concat([vector(7), vector(3)])]]);
    const opened = [];
    const network = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const id = ids.find((photo) => String(url).endsWith(photo));
      opened.push(id);
      return looks.has(id) ? new Response(id) : new Response('', { status: 404 });
    });
    try {
      model.read = async (file, mode) => {
        expect(mode).toBe('photo');
        return looks.get(file.toString());
      };
      const search = () => sorter.post(`${DESK}/visual/search`).attach('piece', PNG, 'piece.png');

      expect((await sorter.get(`${DESK}/visual/ready`)).status).toBe(204);
      expect((await sorter.post(`${DESK}/visual/prepare`)).body).toEqual({ left: 0, total: 3 }); // the broken one never holds the rest
      expect((await sorter.post(`${DESK}/visual/prepare`)).body.left).toBe(0);
      expect(opened.sort()).toEqual([...ids].sort()); // once each
      expect(await PhotoVector.countDocuments()).toBe(2);

      model.read = async (_file, mode) => {
        expect(mode).toBe('piece');
        return vector(3, 8);
      };
      const { body } = await search();
      expect(body.waiting).toBe(1);
      expect(body.items).toHaveLength(2);
      expect(body.items[0]).toMatchObject({ id: ids[2], order: { id: b.id, customer: { name: 'عميلة ب' } } });
      expect(body.items[0].score).toBeGreaterThan(0.95);
      expect(body.items[0].score).toBeGreaterThan(body.items[1].score);
      expect(JSON.stringify(body)).not.toMatch(/receivedAmount|orderPriceSar|balance|receipt|010123/i);

      // found already: never suggested again
      await sorter.put(`${DESK}/orders/${b.id}/found`).send({ photo: ids[2], found: true });
      expect((await search()).body.items.map((item) => item.id)).not.toContain(ids[2]);

      // nothing sent, not a photo, a photo that can't be read, the model is down: each says so
      expect((await sorter.post(`${DESK}/visual/search`)).status).toBe(400);
      expect((await sorter.post(`${DESK}/visual/search`).attach('piece', Buffer.from('<script>'), 'x.png')).body.code).toBe('UNSUPPORTED_FILE');
      model.read = async () => Promise.reject(new Error('bad photo'));
      expect((await search()).body.code).toBe('UNSUPPORTED_FILE');
      model.ready = async () => Promise.reject(new Error('no model'));
      expect((await search()).body.code).toBe('VISUAL_UNAVAILABLE');
    } finally {
      network.mockRestore();
      model.ready = async () => {};
    }
  });
});
