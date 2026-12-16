import { describe, expect, it } from 'vitest';
import { adminClient, client, createOrder, gshToSaudi, orderInGsh, registerCustomer } from './helpers.js';
import { Activity } from '../src/models/Activity.js';

/** One customer with `count` orders, created one after the other (newest last). */
async function customerWithOrders(count, phone = '01012345678') {
  const c = client();
  await registerCustomer(c, { phone });
  const orders = [];
  for (let i = 0; i < count; i += 1) orders.push((await createOrder(c)).body.order);
  return { customer: c, orders };
}

/** Follows nextCursor until the end → every page. */
async function allPages(c, url) {
  const pages = [];
  let cursor = null;
  do {
    const sep = url.includes('?') ? '&' : '?';
    const res = await c.get(`${url}${cursor ? `${sep}cursor=${cursor}` : ''}`);
    expect(res.status).toBe(200);
    pages.push(res.body);
    cursor = res.body.nextCursor;
  } while (cursor && pages.length < 50);
  return pages;
}

describe('infinite scroll — cursor pages', () => {
  it('returns every order exactly once, newest first, a few at a time', async () => {
    const { orders } = await customerWithOrders(5);
    const owner = await adminClient(['owner']);

    const pages = await allPages(owner, '/api/admin/orders?limit=2');
    expect(pages.map((page) => page.items.length)).toEqual([2, 2, 1]);
    expect(pages[0].total).toBe(5); // counted once, with the first page…
    expect(pages[1].total).toBeUndefined(); // …not on every scroll
    expect(pages.at(-1).nextCursor).toBeNull();

    const ids = pages.flatMap((page) => page.items.map((order) => order.id));
    expect(ids).toEqual(orders.map((order) => order.id).reverse());
  });

  it('keeps going from where it was when new orders arrive while scrolling (no duplicates, nothing skipped)', async () => {
    const { customer, orders } = await customerWithOrders(3);
    const owner = await adminClient(['owner']);

    const first = (await owner.get('/api/admin/orders?limit=2')).body;
    await createOrder(customer); // a new order lands on top
    const second = (await owner.get(`/api/admin/orders?limit=2&cursor=${first.nextCursor}`)).body;

    expect([...first.items, ...second.items].map((order) => order.id)).toEqual(orders.map((order) => order.id).reverse());
  });

  it('ignores a malformed cursor and starts from the top', async () => {
    await customerWithOrders(2);
    const owner = await adminClient(['owner']);
    for (const cursor of ['abc', '123_xyz', '{"$gt":1}', '9999999999999999_aaaaaaaaaaaaaaaaaaaaaaaa']) {
      const res = await owner.get(`/api/admin/orders?limit=5&cursor=${encodeURIComponent(cursor)}`);
      expect(res.status, cursor).toBe(200);
      expect(res.body.items, cursor).toHaveLength(2);
    }
  });

  it('pages customers, support conversations, the activity log and "my orders" the same way', async () => {
    const owner = await adminClient(['owner']);
    for (const phone of ['01011111111', '01122222222', '01233333333']) {
      const c = client();
      await registerCustomer(c, { phone });
      const order = (await createOrder(c)).body.order;
      await c.post('/api/support/tickets').send({ topic: 'order', orderId: order.id, message: 'سؤال عن الطلب' });
      await owner.post(`/api/admin/orders/${order.id}/reject`).send({ reason: 'الوصل مش واضح' });
    }

    const customers = await allPages(owner, '/api/admin/customers?limit=2');
    expect(customers.flatMap((page) => page.items)).toHaveLength(3);
    expect(customers[0].items[0]).toMatchObject({ ordersCount: 1 });

    const tickets = await allPages(owner, '/api/admin/support?limit=2');
    expect(new Set(tickets.flatMap((page) => page.items.map((t) => t.id))).size).toBe(3);

    const activity = await allPages(owner, '/api/admin/activity?limit=2');
    expect(activity.flatMap((page) => page.items)).toHaveLength(3);

    const { customer } = await customerWithOrders(3, '01544444444');
    const mine = await allPages(customer, '/api/orders?limit=2');
    expect(mine.flatMap((page) => page.items)).toHaveLength(3);
    expect(mine[0].counts).toMatchObject({ all: 3, active: 3 }); // tab counters with the first page
  });
});

describe('who worked on each order', () => {
  it('lists every step done by the team on each order row, and filters orders by team member', async () => {
    const { orders } = await customerWithOrders(2);
    const owner = await adminClient(['owner'], 'boss', 'Yasmine Owner');
    const accountant = await adminClient(['accountant'], 'mariam', 'Mariam Accountant');
    const sorter = await adminClient(['warehouse'], 'omar', 'Omar Sorter');
    const buyer = await adminClient(['purchasing'], 'abdelrahman', 'Abdelrahman Buyer');

    await accountant.post(`/api/admin/orders/${orders[0].id}/verify-payment`).send({ receivedAmount: 900 });
    const gsh = await orderInGsh(buyer, [orders[0].id]);
    await gshToSaudi(owner, gsh.body.batch.id);
    await sorter.post(`/api/admin/orders/${orders[0].id}/status`).send({ status: 'in_warehouse' });

    const rows = (await owner.get('/api/admin/orders')).body.items;
    const worked = rows.find((row) => row.id === orders[0].id);
    expect(worked.steps.map((step) => [step.status, step.by.name])).toEqual([
      ['payment_verified', 'Mariam Accountant'],
      ['priced', 'Salma Pricing'],
      ['ordered', 'Abdelrahman Buyer'],
      ['in_warehouse', 'Omar Sorter'],
    ]);
    expect(rows.find((row) => row.id === orders[1].id).steps).toEqual([]); // nobody touched it yet

    const team = (await owner.get('/api/admin/team')).body.items;
    const mariam = team.find((member) => member.username === 'mariam');
    const omar = team.find((member) => member.username === 'omar');

    const byMariam = (await owner.get(`/api/admin/orders?handledBy=${mariam.id}`)).body;
    expect(byMariam.items.map((row) => row.id)).toEqual([orders[0].id]);
    expect((await owner.get(`/api/admin/orders?handledBy=${omar.id}&status=pending`)).body.items).toHaveLength(0);

    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    expect((await owner.get(`/api/admin/orders?handledBy=${mariam.id}&handledSince=${tomorrow}`)).body.items).toHaveLength(0);
  });

  it('shows the name of the team member who replied last in the inbox — never to the customer', async () => {
    const c = client();
    await registerCustomer(c);
    const ticket = (await c.post('/api/support/tickets').send({ topic: 'other', message: 'محتاجة مساعدة' })).body.ticket;
    const agent = await adminClient(['support'], 'nour', 'Nour Support');
    await agent.post(`/api/admin/support/${ticket.id}/messages`).send({ message: 'أهلاً بيكي، تحت أمرك' });

    const row = (await agent.get('/api/admin/support')).body.items[0];
    expect(row).toMatchObject({ lastAuthor: 'staff', lastStaff: 'Nour Support' });

    const mine = (await c.get('/api/support/tickets')).body.items[0];
    expect(mine).not.toHaveProperty('lastStaff');
  });
});

describe('team member page — what each person did', () => {
  it('counts today\'s actions per member and breaks them down by type', async () => {
    const { orders } = await customerWithOrders(3);
    const owner = await adminClient(['owner'], 'boss', 'Yasmine Owner');
    const accountant = await adminClient(['accountant'], 'mariam', 'Mariam Accountant');

    await accountant.post(`/api/admin/orders/${orders[0].id}/verify-payment`).send({ receivedAmount: 500 });
    await accountant.post(`/api/admin/orders/${orders[1].id}/verify-payment`).send({ receivedAmount: 700 });
    await accountant.patch(`/api/admin/orders/${orders[1].id}/payment`).send({ receivedAmount: 750 });
    await accountant.post(`/api/admin/orders/${orders[2].id}/reject`).send({ reason: 'الوصل مش واضح' });

    // an action from last week must not count as "today"
    const mariamId = (await owner.get('/api/admin/team')).body.items.find((m) => m.username === 'mariam').id;
    await Activity.create({ actor: mariamId, action: 'order.payment_verified', at: new Date(Date.now() - 8 * 86_400_000) });

    const team = (await owner.get('/api/admin/team')).body.items;
    const mariam = team.find((member) => member.username === 'mariam');
    expect(mariam).toMatchObject({ actionsCount: 5, today: { actions: 4, orders: 3 } });
    expect(team.find((member) => member.username === 'boss')).toMatchObject({ actionsCount: 0, today: { actions: 0, orders: 0 } });

    const today = (await owner.get(`/api/admin/team/${mariam.id}/stats?days=1`)).body;
    expect(today.member).toMatchObject({ name: 'Mariam Accountant', actionsCount: 5 });
    expect(today.totals).toMatchObject({ actions: 4, orders: 3, customers: 1, tickets: 0 });
    expect(today.byAction).toMatchObject({ 'order.payment_verified': 2, 'order.payment_updated': 1, 'order.payment_rejected': 1 });
    expect(today.byGroup.orders).toBe(4);
    expect(today.series.reduce((sum, point) => sum + point.count, 0)).toBe(4); // per hour (Cairo time)

    const month = (await owner.get(`/api/admin/team/${mariam.id}/stats?days=30`)).body;
    expect(month.totals.actions).toBe(5);
    expect(month.series.every((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.key))).toBe(true); // per day

    // the activity of one member since a moment ("today" on their page)
    const since = encodeURIComponent(today.range.from);
    expect((await owner.get(`/api/admin/activity?actor=${mariam.id}&from=${since}`)).body.items).toHaveLength(4);
    expect((await owner.get(`/api/admin/activity?actor=${mariam.id}&action=order.payment_rejected`)).body.items).toHaveLength(1);

    // "the orders she worked on today" = the same 3 orders the number above counts
    const worked = (await owner.get(`/api/admin/orders?handledBy=${mariam.id}&handledSince=${since}`)).body;
    expect(worked.items.map((row) => row.id).sort()).toEqual(orders.map((order) => order.id).sort());
  });

  it('is for the owner only', async () => {
    const accountant = await adminClient(['accountant'], 'mariam');
    const res = await accountant.get('/api/admin/team/0123456789abcdef01234567/stats');
    expect(res.status).toBe(403);

    const owner = await adminClient(['owner'], 'boss');
    expect((await owner.get('/api/admin/team/0123456789abcdef01234567/stats')).status).toBe(404);
  });
});
