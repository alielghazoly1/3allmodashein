import { describe, expect, it } from 'vitest';
import { PRODUCT_EMPTY } from '@3allmoda/shared';
import { deleteImages, uploadImage } from '../src/services/storage.js';
import { Order } from '../src/models/Order.js';
import { StaffUpload } from '../src/models/StaffUpload.js';
import { sweepExpiredStaffUploads } from '../src/modules/admin/uploads/staffUploads.service.js';
import { PNG, adminClient, client, createOrder, registerCustomer } from './helpers.js';

const BAG = 'https://onelink.shein.com/14/bag-abc123';
const PRODUCT = 'https://ar.shein.com/Floral-Dress-p-12345678.html';
const inside = (n) => `https://ar.shein.com/Item-${n}-p-9000000${n}.html`;

async function orderWithBag() {
  const customer = client();
  await registerCustomer(customer);
  const { body } = await createOrder(customer, { links: [BAG, PRODUCT] });
  return { customer, order: body.order };
}

/** A photo the team adds while preparing products — uploaded the moment it is picked. */
const uploadPhoto = (admin) =>
  admin.post('/api/admin/uploads').field('purpose', 'product').attach('file', PNG, { filename: 'product.png', contentType: 'image/png' });

const saveProducts = (admin, orderId, body) => admin.put(`/api/admin/orders/${orderId}/products`).send(body);

describe('the order products the team prepares (team only)', () => {
  it('each product is a link, photos and/or a note — saved at once, and the customer never sees them', async () => {
    const { customer, order } = await orderWithBag();
    const splitter = await adminClient(['splitter'], 'mariam', 'Mariam Splitter');
    const secondSplitter = await adminClient(['splitter'], 'abdelrahman', 'Abdelrahman Splitter');
    const sorter = await adminClient(['warehouse'], 'omar', 'Omar Sorter');

    const first = await uploadPhoto(splitter);
    const second = await uploadPhoto(splitter);
    expect(first.status).toBe(201);
    expect(first.body.upload).toMatchObject({ purpose: 'product', url: expect.stringContaining('https://'), thumbUrl: expect.stringContaining('https://') });
    expect(uploadImage).toHaveBeenCalledWith(expect.any(Buffer), { folder: 'orders/team-products' });

    const saved = await saveProducts(splitter, order.id, {
      rev: 0,
      products: [
        { link: inside(1), qty: '٢', note: 'مقاس M — أسود', images: [first.body.upload.id] },
        { images: [second.body.upload.id] }, // only a photo
        { note: 'الشنطة الحمرا اللي في الفويس' }, // only a note
      ],
    });
    expect(saved.status).toBe(200);
    const { products } = saved.body.order;
    expect(products).toHaveLength(3);
    expect(products[0]).toMatchObject({ link: inside(1), qty: 2, note: 'مقاس M — أسود', by: 'Mariam Splitter' });
    expect(products[0].images).toEqual([expect.objectContaining({ id: expect.any(String), thumbUrl: expect.stringContaining('https://') })]);
    expect(products[1]).toMatchObject({ link: '', note: '', qty: 1 });
    expect(products[2]).toMatchObject({ link: '', note: 'الشنطة الحمرا اللي في الفويس', images: [] });
    expect(saved.body.order).toMatchObject({ productsRev: 1, productsBy: 'Mariam Splitter', productsLegacy: false });
    expect(saved.body.order.links).toEqual([BAG, PRODUCT]); // the customer's links are untouched
    expect(saved.body.activity[0]).toMatchObject({
      action: 'order.products_updated',
      actor: { name: 'Mariam Splitter' },
      details: { products: 3, pieces: 4, photos: 2 },
    });
    expect(await StaffUpload.countDocuments()).toBe(0); // the photos now belong to the order

    // the whole team sees them (the sorter checks them when the bag arrives)… but only «مسؤول التقسيم» prepares them —
    // not the sorting team, nor the payment reviewer, nor the GSH buyer
    expect((await sorter.get(`/api/admin/orders/${order.id}`)).body.order.products).toHaveLength(3);
    for (const other of [sorter, await adminClient(['accountant'], 'nour'), await adminClient(['purchasing'], 'karim')]) {
      expect((await saveProducts(other, order.id, { rev: 1, products: [] })).status).toBe(403);
      expect((await uploadPhoto(other)).status).toBe(403);
    }

    // another splitter edits it: the photo moves to the first product, the note-only product goes
    const [dress, photoOnly] = products;
    const edited = await saveProducts(secondSplitter, order.id, {
      rev: 1,
      products: [
        { id: dress.id, link: dress.link, qty: 1, note: dress.note, images: [dress.images[0].id, photoOnly.images[0].id] },
        { link: inside(2) },
      ],
    });
    expect(edited.status).toBe(200);
    expect(edited.body.order.products.map((product) => [product.images.length, product.by])).toEqual([
      [2, 'Mariam Splitter'], // who added it stays
      [0, 'Abdelrahman Splitter'],
    ]);
    expect(edited.body.order.productsRev).toBe(2);
    expect(deleteImages).toHaveBeenLastCalledWith([]); // no photo was dropped

    // a photo taken off the list is deleted from storage
    const kept = edited.body.order.products[0];
    await saveProducts(secondSplitter, order.id, { rev: 2, products: [{ id: kept.id, link: kept.link, images: [kept.images[1].id] }] });
    expect(deleteImages).toHaveBeenLastCalledWith([expect.stringContaining('orders/team-products')]);

    // someone saved meanwhile: an editor opened earlier never overwrites it
    const stale = await saveProducts(splitter, order.id, { rev: 1, products: [{ note: 'قديم' }] });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('PRODUCTS_CHANGED');

    // the customer still sees exactly what they sent
    const mine = (await customer.get(`/api/orders/${order.id}`)).body;
    expect(mine.order.links).toEqual([BAG, PRODUCT]);
    expect(JSON.stringify(mine)).not.toMatch(/products|Item-1|مقاس M|team-products/);
  });

  it("only takes the member's own uploads, and names a photo that is gone", async () => {
    const { order } = await orderWithBag();
    const splitter = await adminClient(['splitter'], 'mariam');
    const secondSplitter = await adminClient(['splitter'], 'abdelrahman');

    const photo = (await uploadPhoto(splitter)).body.upload;
    const res = await saveProducts(secondSplitter, order.id, { rev: 0, products: [{ link: inside(1) }, { images: [photo.id] }] });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('UPLOAD_MISSING');
    expect(res.body.errors).toEqual([{ field: 'products.1.images.0', message: expect.stringMatching(/مبقتش موجودة/) }]);
    expect(await StaffUpload.countDocuments({ claimedFor: { $exists: true } })).toBe(0); // released for its owner
    expect((await saveProducts(splitter, order.id, { rev: 0, products: [{ images: [photo.id] }] })).status).toBe(200);
  });

  it('explains every invalid product, row by row', async () => {
    const { order } = await orderWithBag();
    const owner = await adminClient(['owner']);

    const bad = await saveProducts(owner, order.id, {
      rev: 0,
      products: [{ link: '', note: '  ' }, { link: 'https://evil.com/p-1.html' }, { link: inside(2), qty: 500 }, { note: 'x'.repeat(501) }],
    });
    expect(bad.status).toBe(422);
    expect(bad.body.errors.map((error) => error.field).sort()).toEqual(['products.0.link', 'products.1.link', 'products.2.qty', 'products.3.note']);
    expect(bad.body.errors.find((error) => error.field === 'products.0.link').message).toBe(PRODUCT_EMPTY);

    expect((await saveProducts(owner, order.id, { products: [] })).status).toBe(422); // no version
    expect((await saveProducts(owner, 'aaaaaaaaaaaaaaaaaaaaaaaa', { rev: 0, products: [] })).status).toBe(404);
    // the same link twice is fine — e.g. one dress in two sizes
    const twice = await saveProducts(owner, order.id, { rev: 0, products: [{ link: inside(1), note: 'S' }, { link: inside(1), note: 'M' }] });
    expect(twice.status).toBe(200);
  });

  it('bag links split before the product list show as products until the first save replaces them', async () => {
    const { order } = await orderWithBag();
    const owner = await adminClient(['owner'], 'yasmine', 'Yasmine Owner');
    await Order.updateOne(
      { _id: order.id },
      { $push: { linkSplits: { source: BAG, products: [{ link: inside(1), qty: 2, note: 'L' }, { link: inside(2) }] } } },
    );

    const before = (await owner.get(`/api/admin/orders/${order.id}`)).body.order;
    expect(before.productsLegacy).toBe(true);
    expect(before.products).toEqual([
      expect.objectContaining({ id: null, link: inside(1), qty: 2, note: 'L', images: [] }),
      expect.objectContaining({ id: null, link: inside(2), qty: 1 }),
    ]);

    const saved = await saveProducts(owner, order.id, { rev: 0, products: before.products.map(({ link, qty, note }) => ({ link, qty, note })) });
    expect(saved.status).toBe(200);
    expect(saved.body.order).toMatchObject({ productsLegacy: false, productsRev: 1 });
    expect(saved.body.order.products.every((product) => product.id && product.by === 'Yasmine Owner')).toBe(true);
    expect((await Order.findById(order.id).lean()).linkSplits).toBeUndefined();
  });

  it('photos nobody saved are deleted after a day — a photo an order kept is never touched', async () => {
    const { order } = await orderWithBag();
    const owner = await adminClient(['owner']);
    const abandoned = (await uploadPhoto(owner)).body.upload;
    const used = (await uploadPhoto(owner)).body.upload;
    await saveProducts(owner, order.id, { rev: 0, products: [{ images: [used.id] }] });

    // a save that stopped halfway left the entry of a photo the order kept
    const keptPublicId = (await Order.findById(order.id).lean()).products[0].images[0].publicId;
    await StaffUpload.create({ admin: (await StaffUpload.db.model('Admin').findOne())._id, purpose: 'product', media: { publicId: keptPublicId }, claimedFor: order.id });
    await StaffUpload.updateMany({}, { $set: { createdAt: new Date(Date.now() - 25 * 3_600_000) } });

    const deleted = await sweepExpiredStaffUploads({ force: true });
    expect(deleted).toBe(1);
    expect(deleteImages).toHaveBeenLastCalledWith([expect.not.stringMatching(keptPublicId)]);
    expect(await StaffUpload.countDocuments()).toBe(0);
    expect(abandoned.id).toBeTruthy();
  });
});
