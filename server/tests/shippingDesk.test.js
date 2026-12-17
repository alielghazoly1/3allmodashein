import { describe, expect, it } from 'vitest';
import { adminClient, client, createOrder, registerCustomer } from './helpers.js';
import { Order } from '../src/models/Order.js';

/** One order of a new customer, already sorted, with its three numbers. */
async function sortedOrder(index, governorate, payment) {
  const customer = client();
  await registerCustomer(customer, { phone: `0101111222${index}` });
  const { order } = (await createOrder(customer, { address: { governorate, area: 'مركز', details: 'شارع الجيش، عمارة 5' } })).body;
  await Order.updateOne({ _id: order.id }, { $set: { status: 'sorted', payment } });
  return order;
}

describe('the shipping desk', () => {
  it('says what is collected from each customer, the total of the desk, and the orders of each governorate', async () => {
    const half = await sortedOrder(1, 'الغربية', { receivedAmount: 700, orderPriceSar: 100, sarRate: 14 });
    await sortedOrder(2, 'القاهرة', { receivedAmount: 1000.5, orderPriceSar: 100, sarRate: 13 });
    const full = await sortedOrder(3, 'القاهرة', { receivedAmount: 1500, orderPriceSar: 100, sarRate: 13 });
    const unpriced = await sortedOrder(4, 'القاهرة', { receivedAmount: 300 });
    const shipper = await adminClient(['shipping'], 'hassan');

    const { body: desk } = await shipper.get('/api/admin/orders/shipping-summary?status=sorted');
    expect(desk).toEqual({ orders: 4, remaining: 999.5, unpriced: 1, governorates: [{ name: 'القاهرة', count: 3 }, { name: 'الغربية', count: 1 }] });

    const rows = (await shipper.get('/api/admin/orders?status=sorted')).body.items;
    const collectOf = (order) => rows.find((row) => row.id === order.id).collect;
    expect(collectOf(half)).toEqual({ paid: 700, total: 1400, remaining: 700 });
    expect(collectOf(full)).toEqual({ paid: 1500, total: 1300, remaining: 0 });
    expect(collectOf(unpriced)).toEqual({ paid: 300, total: null, remaining: null });
    expect(JSON.stringify(rows)).not.toMatch(/orderPriceSar|sarRate|receivedAmount/); // pounds only

    const garbia = (await shipper.get(`/api/admin/orders?status=sorted&governorate=${encodeURIComponent('الغربية')}`)).body.items;
    expect(garbia.map((row) => row.id)).toEqual([half.id]);
    const { order } = (await shipper.get(`/api/admin/orders/${half.id}`)).body;
    expect(order).toMatchObject({ collect: { remaining: 700 }, payment: null });

    // without a waybill: shipped all the same
    expect((await shipper.post('/api/admin/orders/bulk/status').send({ ids: [half.id], status: 'shipping' })).body.moved).toBe(1);
  });

  it('nobody else gets the money of a shipment, nor does the shipping team before the order is ready', async () => {
    const order = await sortedOrder(1, 'الغربية', { receivedAmount: 700, orderPriceSar: 100, sarRate: 14 });
    for (const role of ['warehouse', 'support', 'saudi']) {
      const member = await adminClient([role], `m-${role}`);
      expect((await member.get('/api/admin/orders/shipping-summary')).status).toBe(403);
      expect((await member.get(`/api/admin/orders/${order.id}`)).body.order).toMatchObject({ collect: null, payment: null });
    }
    await Order.updateOne({ _id: order.id }, { $set: { status: 'in_warehouse' } });
    const shipper = await adminClient(['shipping'], 'hassan');
    expect((await shipper.get(`/api/admin/orders/${order.id}`)).body.order.collect).toBeNull();
  });
});
