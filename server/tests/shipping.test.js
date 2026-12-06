import { describe, expect, it } from 'vitest';
import { deleteImages, uploadImage } from '../src/services/storage.js';
import { ADDRESS, PNG, adminClient, client, createOrder, gshToSaudi, orderInGsh, registerCustomer } from './helpers.js';

/** Two orders of one customer, paid, bought in a GSH, arrived and sorted — ready for the courier. */
async function sortedOrders() {
  const customer = client();
  await registerCustomer(customer);
  const accountant = await adminClient(['accountant'], 'mariam');
  const buyer = await adminClient(['purchasing'], 'abdelrahman');
  const sorter = await adminClient(['warehouse'], 'omar');
  const owner = await adminClient(['owner'], 'boss');
  const ids = [];
  for (let i = 0; i < 2; i += 1) {
    const { order } = (await createOrder(customer)).body;
    await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1000 });
    ids.push(order.id);
  }
  const { batch } = (await orderInGsh(buyer, ids)).body;
  await gshToSaudi(owner, batch.id);
  await sorter.post(`/api/admin/batches/${batch.id}/arrive`).send({});
  for (const id of ids) await sorter.post(`/api/admin/orders/${id}/sort`);
  return { customer, sorter, ids };
}

const attachWaybill = (admin, orderId) =>
  admin.put(`/api/admin/orders/${orderId}/waybill`).attach('waybill', PNG, { filename: 'waybill.png', contentType: 'image/png' });

describe('shipping — the waybill, and many orders handed to the courier at once', () => {
  it('shows who and where for every order ready to ship, keeps one waybill photo each, and ships them together', async () => {
    const { customer, sorter, ids } = await sortedOrders();
    const shipper = await adminClient(['shipping'], 'hassan', 'Hassan Shipping');
    const pending = (await createOrder(customer)).body.order;

    // the desk: name, phone and the full address of each order to copy for the courier
    const ready = (await shipper.get('/api/admin/orders?status=sorted')).body.items;
    expect(ready).toHaveLength(2);
    expect(ready[0]).toMatchObject({ customer: { name: 'Mona Ali', phone: '+201012345678' }, address: ADDRESS, waybill: null });

    // a waybill is only for orders that are ready to ship
    expect((await attachWaybill(shipper, pending.id)).status).toBe(409);
    expect((await attachWaybill(sorter, ids[0])).status).toBe(403);

    const first = await attachWaybill(shipper, ids[0]);
    expect(first.status).toBe(200);
    expect(first.body.order.waybill).toMatchObject({ thumbUrl: expect.stringContaining('waybills'), uploadedBy: 'Hassan Shipping' });
    expect(uploadImage).toHaveBeenLastCalledWith(expect.any(Buffer), { folder: 'waybills' });
    expect(first.body.activity[0]).toMatchObject({ action: 'order.waybill_added', actor: { name: 'Hassan Shipping' } });

    // a new photo replaces the old one (deleted from storage)
    const old = first.body.order.waybill.url;
    const replaced = await attachWaybill(shipper, ids[0]);
    expect(replaced.body.order.waybill.url).not.toBe(old);
    expect(deleteImages).toHaveBeenLastCalledWith([expect.stringContaining('waybills')]);
    expect(replaced.body.activity[0].details).toEqual({ replaced: true });

    // the customer sees it only once the order is with the courier
    expect((await customer.get(`/api/orders/${ids[0]}`)).body.order).toMatchObject({ address: ADDRESS, waybill: null });

    // many at once; an order that isn't ready is reported, never moved
    expect((await sorter.post('/api/admin/orders/bulk/status').send({ ids, status: 'shipping' })).status).toBe(403);
    const shipped = await shipper.post('/api/admin/orders/bulk/status').send({ ids: [...ids, pending.id], status: 'shipping', note: 'مع بوسطة' });
    expect(shipped.status).toBe(200);
    expect(shipped.body).toEqual({ moved: 2, skipped: [{ id: pending.id, code: pending.code, status: 'pending' }] });

    const mine = (await customer.get(`/api/orders/${ids[0]}`)).body.order;
    expect(mine.status).toBe('shipping');
    expect(mine.waybill).toMatchObject({ url: expect.stringContaining('https://'), thumbUrl: expect.stringContaining('https://') });
    expect(mine.timeline.at(-1)).toMatchObject({ status: 'shipping', note: 'مع بوسطة' });
    expect((await customer.get(`/api/orders/${ids[1]}`)).body.order.waybill).toBeNull(); // shipped without one (yet)

    // who did it, on every order
    const log = (await shipper.get(`/api/admin/orders/${ids[1]}`)).body.activity[0];
    expect(log).toMatchObject({ action: 'order.shipped', actor: { name: 'Hassan Shipping' }, details: { note: 'مع بوسطة' } });

    // added after shipping, taken off again
    expect((await attachWaybill(shipper, ids[1])).status).toBe(200);
    const removed = await shipper.delete(`/api/admin/orders/${ids[1]}/waybill`);
    expect(removed.status).toBe(200);
    expect(removed.body.order.waybill).toBeNull();
    expect((await shipper.delete(`/api/admin/orders/${ids[1]}/waybill`)).status).toBe(404);

    // the shipping team's own reference: the courier's number and a note — never the customer's
    expect((await shipper.patch(`/api/admin/orders/${pending.id}/shipment`).send({ reference: '1' })).status).toBe(409);
    expect((await sorter.patch(`/api/admin/orders/${ids[0]}/shipment`).send({ reference: '1' })).status).toBe(403);
    const info = await shipper.patch(`/api/admin/orders/${ids[0]}/shipment`).send({ reference: ' BST-99812 ', note: 'المندوب هيتصل قبلها' });
    expect(info.status).toBe(200);
    expect(info.body.order.shipment).toMatchObject({ reference: 'BST-99812', note: 'المندوب هيتصل قبلها', updatedBy: 'Hassan Shipping' });
    expect(info.body.activity[0]).toMatchObject({ action: 'order.shipment_updated', details: { reference: 'BST-99812' } });
    expect((await shipper.get('/api/admin/orders?status=shipping')).body.items.find((row) => row.id === ids[0]).shipment.reference).toBe('BST-99812');
    expect(JSON.stringify((await customer.get(`/api/orders/${ids[0]}`)).body)).not.toMatch(/BST-99812|المندوب/);
    const cleared = await shipper.patch(`/api/admin/orders/${ids[0]}/shipment`).send({ reference: '', note: '' });
    expect(cleared.body.order.shipment).toMatchObject({ reference: '', note: '' });

    // delivered together too
    const delivered = await shipper.post('/api/admin/orders/bulk/status').send({ ids, status: 'delivered' });
    expect(delivered.body).toEqual({ moved: 2, skipped: [] });
  });

  it('only takes steps that exist for many orders', async () => {
    const shipper = await adminClient(['shipping']);
    const id = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    expect((await shipper.post('/api/admin/orders/bulk/status').send({ ids: [id], status: 'sorted' })).status).toBe(422);
    expect((await shipper.post('/api/admin/orders/bulk/status').send({ ids: [], status: 'shipping' })).status).toBe(422);
    expect((await shipper.post('/api/admin/orders/bulk/status').send({ ids: [id], status: 'shipping' })).body).toEqual({
      moved: 0,
      skipped: [],
    });
  });
});
