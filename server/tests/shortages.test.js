import { describe, expect, it } from 'vitest';
import { SHEIN_LINK, adminClient, client, createOrder, gshToSaudi, orderInGsh, registerCustomer, uploadOrderFile } from './helpers.js';

const PRODUCT_LINK = 'https://ar.shein.com/Floral-Dress-p-87654321.html';

/** An order with two photos from the customer, paid, split into two products — and the team around it. */
async function paidOrder() {
  const customer = client();
  await registerCustomer(customer);
  const images = [];
  for (let i = 0; i < 2; i += 1) images.push((await uploadOrderFile(customer, 'image')).body.upload.id);
  const { order } = (await createOrder(customer, { images })).body;

  const accountant = await adminClient(['accountant'], 'mariam', 'Mariam');
  const splitter = await adminClient(['splitter'], 'salma', 'Salma');
  const buyer = await adminClient(['purchasing'], 'abdelrahman');
  const sorter = await adminClient(['warehouse'], 'omar', 'Omar Sorting');
  const shipper = await adminClient(['shipping'], 'hassan');
  const owner = await adminClient(['owner'], 'boss');
  await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1000 });
  const split = await splitter.put(`/api/admin/orders/${order.id}/products`).send({
    rev: 0,
    products: [
      { link: PRODUCT_LINK, qty: 2, note: 'مقاس M' },
      { link: SHEIN_LINK, qty: 1 },
    ],
  });
  expect(split.status).toBe(200);
  return { customer, order: split.body.order, accountant, splitter, buyer, sorter, shipper, owner };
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
  it('the sorting team marks what is missing, per product, and it is settled with who and how', async () => {
    const { customer, order, accountant, sorter, shipper } = await arrivedOrder();
    const url = `/api/admin/orders/${order.id}/shortages`;
    const [dress] = order.products;

    // only the sorting team writes them
    expect((await shipper.post(url).send({ what: 'فستان', qty: 1 })).status).toBe(403);

    const added = await sorter.post(url).send({ product: dress.id, what: 'قطعة من الاتنين مجتش', qty: '١' });
    expect(added.status).toBe(200);
    expect(added.body.order.openShortages).toBe(1);
    expect(added.body.order.shortages).toEqual([
      expect.objectContaining({ product: dress.id, productLink: PRODUCT_LINK, what: 'قطعة من الاتنين مجتش', qty: 1, by: 'Omar Sorting', resolved: false }),
    ]);
    expect(added.body.activity[0]).toMatchObject({ action: 'order.shortage_added', actor: { name: 'Omar Sorting' } });

    // something not in the product list; a product that isn't the order's is refused
    expect((await sorter.post(url).send({ what: 'الشنطة الهدية', qty: 1 })).body.order.openShortages).toBe(2);
    const stranger = await sorter.post(url).send({ product: '0123456789abcdef01234567', what: 'x' });
    expect(stranger.status).toBe(422);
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

describe("the customer's photos become products of the split", () => {
  it('a link on a photo makes it a product (or joins the product with that link), and taking it off undoes it', async () => {
    const { customer, order, accountant, splitter, sorter } = await paidOrder();
    const [first, second] = order.request.images;
    expect(first).toMatchObject({ ref: expect.stringMatching(/^[\w-]{16}$/), product: null, link: null });
    expect(first.ref).not.toBe(second.ref);
    const url = (image) => `/api/admin/orders/${order.id}/request-images/${image.ref}`;
    const NEW_LINK = 'https://ar.shein.com/Blouse-p-11112222.html';

    expect((await sorter.patch(url(first)).send({ link: NEW_LINK })).status).toBe(403);
    expect((await accountant.patch(url(first)).send({ link: NEW_LINK })).status).toBe(403);
    expect((await splitter.patch(url(first)).send({ link: 'https://example.com/x' })).status).toBe(422);
    expect((await splitter.patch(`/api/admin/orders/${order.id}/request-images/AAAAAAAAAAAAAAAA`).send({ link: NEW_LINK })).status).toBe(404);

    // a new link → a third product, made of the photo
    // pasted with the words of the SHEIN app's share message around it
    const added = await splitter.patch(url(first)).send({ link: `لقيت المنتج ده على SHEIN 😍 ${NEW_LINK} شوفيه` });
    expect(added.status).toBe(200);
    const products = added.body.order.products;
    expect(products).toHaveLength(3);
    expect(products[2]).toMatchObject({ link: NEW_LINK, photo: { ref: first.ref, thumbUrl: first.thumbUrl }, by: 'Salma' });
    expect(added.body.order.request.images[0]).toMatchObject({ product: { id: products[2].id, number: 3 }, link: NEW_LINK, linkedBy: 'Salma' });
    expect(added.body.activity[0]).toMatchObject({ action: 'order.photo_linked', details: { linked: true, product: 3 } });

    // a link the list already has → the photo joins that product (no double)
    const joined = await splitter.patch(url(second)).send({ link: `${PRODUCT_LINK}?src_identifier=bag&main_attr=1` });
    expect(joined.body.order.products).toHaveLength(3);
    expect(joined.body.order.products[0]).toMatchObject({ link: PRODUCT_LINK, note: 'مقاس M', photo: { ref: second.ref } });

    // changing the link of a photo changes its product
    const changed = await splitter.patch(url(first)).send({ link: 'https://ar.shein.com/Skirt-p-33334444.html' });
    expect(changed.body.order.products[2].link).toContain('p-33334444');

    // the editor keeps the photo on save; a photo the order doesn't have is refused
    const saved = changed.body.order;
    const payload = saved.products.map((product) => ({ id: product.id, link: product.link, note: product.note, qty: product.qty, images: [], ...(product.photo && { photo: product.photo.ref }) }));
    const kept = await splitter.put(`/api/admin/orders/${order.id}/products`).send({ rev: saved.productsRev, products: payload });
    expect(kept.status).toBe(200);
    expect(kept.body.order.products[2].photo.ref).toBe(first.ref);
    const twice = await splitter.put(`/api/admin/orders/${order.id}/products`).send({ rev: kept.body.order.productsRev, products: [...payload.slice(0, 2), { ...payload[2], photo: second.ref }] });
    expect(twice.status).toBe(422);
    const stranger = await splitter.put(`/api/admin/orders/${order.id}/products`).send({ rev: kept.body.order.productsRev, products: [{ photo: 'BBBBBBBBBBBBBBBB' }] });
    expect(stranger.status).toBe(422);

    // taking the link off: a product that was only the photo leaves the list; one with a note keeps it, without the photo
    const untied = await splitter.patch(url(first)).send({ link: null });
    expect(untied.body.order.products).toHaveLength(2);
    expect(untied.body.order.request.images[0]).toMatchObject({ product: null, link: null });
    const left = await splitter.patch(url(second)).send({ link: '' });
    expect(left.body.order.products[0]).toMatchObject({ link: PRODUCT_LINK, note: 'مقاس M', photo: null });

    // the customer sees their photos as they sent them
    const mine = (await customer.get(`/api/orders/${order.id}`)).body.order.request.images[0];
    expect(mine.link).toBeUndefined();
    expect(mine.ref).toBeUndefined();
  });
});
