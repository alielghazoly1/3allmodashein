import { describe, expect, it } from 'vitest';
import { PNG, adminClient, client, createOrder, gshToSaudi, orderInGsh, registerCustomer } from './helpers.js';

async function customerWithOrder(phone = '01012345678') {
  const c = client();
  await registerCustomer(c, { phone });
  const res = await createOrder(c);
  return { customer: c, order: res.body.order };
}

describe('activity log — every action carries the name of who did it', () => {
  it('records each step of an order with the team member who did it', async () => {
    const { order } = await customerWithOrder();
    const owner = await adminClient(['owner'], 'yasmine', 'Yasmine Owner');
    const accountant = await adminClient(['accountant'], 'mariam', 'Mariam Accountant');
    const sorter = await adminClient(['warehouse'], 'omar', 'Omar Sorter');
    const shipper = await adminClient(['shipping'], 'hassan', 'Hassan Shipping');
    const buyer = await adminClient(['purchasing'], 'abdelrahman', 'Abdelrahman Buyer');

    await accountant.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1500 });
    await accountant.patch(`/api/admin/orders/${order.id}/payment`).send({ receivedAmount: 1250 });
    const gsh = await orderInGsh(buyer, [order.id]);
    await gshToSaudi(owner, gsh.body.batch.id);
    await sorter.post(`/api/admin/orders/${order.id}/status`).send({ status: 'in_warehouse' });
    await sorter.post(`/api/admin/orders/${order.id}/sort`).attach('photos', PNG, { filename: '1.png', contentType: 'image/png' });
    await shipper.post(`/api/admin/orders/${order.id}/status`).send({ status: 'shipping' });
    const delivered = await shipper.post(`/api/admin/orders/${order.id}/status`).send({ status: 'delivered', note: 'استلمه بنفسه' });
    expect(delivered.status).toBe(200);

    // The order page: who did what, newest first
    const steps = delivered.body.activity.map((a) => [a.action, a.actor.name]);
    expect(steps).toEqual([
      ['order.delivered', 'Hassan Shipping'],
      ['order.shipped', 'Hassan Shipping'],
      ['order.sorted', 'Omar Sorter'],
      ['order.arrived', 'Omar Sorter'],
      ['order.ordered', 'Abdelrahman Buyer'],
      // «مسؤول التقسيم» gives it the OK before it can be bought: the products, the price, the confirmation
      ['order.split_confirmed', 'Salma Splitter'],
      ['order.priced', 'Salma Splitter'],
      ['order.products_updated', 'Salma Splitter'],
      ['order.payment_updated', 'Mariam Accountant'],
      ['order.payment_verified', 'Mariam Accountant'],
    ]);
    expect(delivered.body.activity[0].details).toEqual({ note: 'استلمه بنفسه' });
    expect(delivered.body.activity[2].details).toMatchObject({ photos: 1 });
    expect(delivered.body.order.timeline.at(-1).by.name).toBe('Hassan Shipping');

    // Money stays hidden from roles without finance access — even inside the log
    const forSorter = (await sorter.get(`/api/admin/orders/${order.id}`)).body.activity;
    expect(JSON.stringify(forSorter)).not.toMatch(/receivedAmount|orderPriceSar|sarRate|1500|1250/);
    const forOwner = (await owner.get(`/api/admin/orders/${order.id}`)).body.activity;
    expect(forOwner.find((a) => a.action === 'order.payment_updated').details).toEqual({ receivedAmount: { from: 1500, to: 1250 } });

    // The orders list shows the last step and who did it
    const rows = (await owner.get('/api/admin/orders')).body.items;
    expect(rows[0].lastStep).toMatchObject({ status: 'delivered', by: 'Hassan Shipping' });
  });

  it('the owner sees the whole log, filtered by person or by type', async () => {
    const { order } = await customerWithOrder();
    const owner = await adminClient(['owner'], 'yasmine', 'Yasmine Owner');
    const accountant = await adminClient(['accountant'], 'mariam', 'Mariam Accountant');
    await accountant.post(`/api/admin/orders/${order.id}/reject`).send({ reason: 'الوصل مش واضح' });

    const mona = (await owner.get('/api/admin/customers')).body.items[0];
    await owner.post(`/api/admin/customers/${mona.id}/reset-password`);
    await owner.patch(`/api/admin/customers/${mona.id}`).send({ isActive: false });

    const all = (await owner.get('/api/admin/activity')).body;
    expect(all.items.map((a) => [a.action, a.actor.name])).toEqual([
      ['customer.disabled', 'Yasmine Owner'],
      ['customer.password_reset', 'Yasmine Owner'],
      ['order.payment_rejected', 'Mariam Accountant'],
    ]);
    expect(all.items[2]).toMatchObject({ order: { code: order.code }, customer: { name: 'Mona Ali' }, details: { reason: 'الوصل مش واضح' } });

    const team = (await owner.get('/api/admin/team')).body.items;
    const mariam = team.find((m) => m.username === 'mariam');
    expect(mariam.actionsCount).toBe(1);
    expect(mariam.lastActionAt).toBeTruthy();

    expect((await owner.get(`/api/admin/activity?actor=${mariam.id}`)).body.items).toHaveLength(1);
    expect((await owner.get('/api/admin/activity?group=customers')).body.items).toHaveLength(2);
    expect((await owner.get(`/api/admin/activity?customer=${mona.id}`)).body.total).toBe(3);

    // Only the owner reads the whole log
    expect((await accountant.get('/api/admin/activity')).status).toBe(403);
  });

  it('logs team changes and settings changes', async () => {
    const owner = await adminClient(['owner'], 'yasmine', 'Yasmine Owner');
    const created = await owner.post('/api/admin/team').send({ name: 'Nour Support', username: 'nour', roles: ['support'], password: 'Support123' });
    expect(created.status).toBe(201);
    await owner.patch(`/api/admin/team/${created.body.admin.id}`).send({ isActive: false });
    await owner.patch(`/api/admin/team/${created.body.admin.id}`).send({ roles: ['support', 'shipping'] });
    await owner.patch('/api/admin/settings').send({ supportWhatsapp: '01198765432' });

    const items = (await owner.get('/api/admin/activity')).body.items;
    expect(items.map((a) => a.action)).toEqual(['settings.updated', 'team.member_updated', 'team.member_disabled', 'team.member_created']);
    expect(items[0].details).toEqual({ changed: ['supportWhatsapp'] });
    expect(items[1]).toMatchObject({ member: { name: 'Nour Support' }, details: { changed: ['roles'], roles: ['support', 'shipping'] } });
    expect(items.every((a) => a.actor.name === 'Yasmine Owner')).toBe(true);
  });
});

describe('site settings (owner)', () => {
  it('the owner sets the support WhatsApp number and the auto-reply from the dashboard', async () => {
    const owner = await adminClient(['owner'], 'yasmine', 'Yasmine Owner');
    const accountant = await adminClient(['accountant'], 'mariam');

    expect((await accountant.get('/api/admin/settings')).status).toBe(403);
    expect((await accountant.patch('/api/admin/settings').send({ supportWhatsapp: '01198765432' })).status).toBe(403);

    const before = (await owner.get('/api/admin/settings')).body.settings;
    expect(before).toMatchObject({ autoReplyEnabled: true, defaults: { autoReplyMessage: expect.any(String) } });

    const saved = await owner.patch('/api/admin/settings').send({ supportWhatsapp: '١١٩٨٧٦٥٤٣٢', autoReplyMessage: 'وصلتنا رسالتك ✨' });
    expect(saved.status).toBe(200);
    expect(saved.body.settings).toMatchObject({ supportWhatsapp: '+201198765432', autoReplyMessage: 'وصلتنا رسالتك ✨', updatedBy: 'Yasmine Owner' });

    // customers see the new number right away (no server restart)
    expect((await client().get('/api/config')).body.support.whatsapp).toBe('+201198765432');

    const mona = client();
    await registerCustomer(mona);
    const first = await mona.post('/api/support/tickets').send({ topic: 'other', message: 'hello' });
    expect(first.body.ticket.messages[1]).toMatchObject({ author: 'system', body: 'وصلتنا رسالتك ✨' });

    // the owner can turn the automatic reply off
    await owner.patch('/api/admin/settings').send({ autoReplyEnabled: false });
    const second = await mona.post('/api/support/tickets').send({ topic: 'other', message: 'hello again' });
    expect(second.body.ticket.messages.map((m) => m.author)).toEqual(['customer']);

    // invalid values are explained
    const bad = await owner.patch('/api/admin/settings').send({ supportWhatsapp: '123', supportInstagram: 'javascript:alert(1)' });
    expect(bad.status).toBe(422);
    expect(bad.body.errors.map((e) => e.field).sort()).toEqual(['supportInstagram', 'supportWhatsapp']);

    // clearing the number falls back to server/.env (none in tests)
    await owner.patch('/api/admin/settings').send({ supportWhatsapp: '' });
    expect((await client().get('/api/config')).body.support.whatsapp).toBeNull();
  });
});
