import { describe, expect, it } from 'vitest';
import { PNG, WAV, adminClient, client, createOrder, registerCustomer } from './helpers.js';

async function customer(phone = '01012345678', name = 'Mona Ali') {
  const c = client();
  await registerCustomer(c, { phone, name });
  return c;
}

describe('customer support', () => {
  it('runs a full conversation between a customer and the team', async () => {
    const mona = await customer();
    const { body: orderBody } = await createOrder(mona);
    const orderId = orderBody.order.id;

    const created = await mona.post('/api/support/tickets').send({ topic: 'order', orderId, message: 'طلبي اتأخر، وصل لحد فين؟' });
    expect(created.status).toBe(201);
    const { ticket } = created.body;
    expect(ticket.code).toMatch(/^S-[2-9A-HJ-NP-Z]{6}$/);
    expect(ticket).toMatchObject({ topic: 'order', status: 'open', order: { code: orderBody.order.code } });

    // Any team member can answer (the sorting team too — customers call whoever is free)
    const sorter = await adminClient(['warehouse'], 'omar');
    const inbox = await sorter.get('/api/admin/support?status=open');
    expect(inbox.body.items.map((t) => t.id)).toEqual([ticket.id]);
    expect(inbox.body.items[0].customer.name).toBe('Mona Ali');
    expect((await sorter.get('/api/admin/support/summary')).body.counts.open).toBe(1);

    const reply = await sorter.post(`/api/admin/support/${ticket.id}/messages`).send({ message: 'طلبك وصل المخزن وبيتفرز النهارده ✨' });
    expect(reply.status).toBe(200);
    expect(reply.body.ticket.status).toBe('answered');

    // The customer gets an unread badge, then reads the reply (after the automatic acknowledgment)
    expect((await mona.get('/api/support/unread')).body.unread).toBe(1);
    const opened = await mona.get(`/api/support/tickets/${ticket.id}`);
    expect(opened.body.ticket.messages.map((m) => m.author)).toEqual(['customer', 'system', 'staff']);
    expect(opened.body.ticket.messages[2]).toMatchObject({ author: 'staff', staffName: 'Admin' });
    expect((await mona.get('/api/support/unread')).body.unread).toBe(0);

    // Customer answers → waiting for the team again; closing and re-opening work
    const again = await mona.post(`/api/support/tickets/${ticket.id}/messages`).send({ message: 'تمام شكراً' });
    expect(again.body.ticket.status).toBe('open');
    const closed = await sorter.patch(`/api/admin/support/${ticket.id}`).send({ status: 'closed' });
    expect(closed.body.ticket.status).toBe('closed');
    const reopened = await mona.post(`/api/support/tickets/${ticket.id}/messages`).send({ message: 'سؤال كمان' });
    expect(reopened.body.ticket.status).toBe('open');

    const list = await mona.get('/api/support/tickets');
    expect(list.body.items[0]).toMatchObject({ id: ticket.id, preview: 'سؤال كمان', lastAuthor: 'customer' });
  });

  it('knows since when the customer has been waiting for an answer — and the open customer page shows it', async () => {
    const mona = await customer();
    const team = await adminClient(['support']);
    const { ticket } = (await mona.post('/api/support/tickets').send({ topic: 'other', message: 'عندي سؤال' })).body;
    const view = async () => (await team.get(`/api/admin/support/${ticket.id}`)).body.ticket;
    const customerId = (await mona.get('/api/auth/me')).body.user.id;
    const badge = async () => (await team.get(`/api/admin/customers/${customerId}/presence`)).body.support;

    const first = await view();
    expect(first.waitingSince).toBe(first.messages[0].at); // since the first message, not the automatic reply
    expect(await badge()).toEqual({ total: 1, waitingSince: [first.waitingSince] });

    // more messages before anyone answers: still waiting since the first one
    await mona.post(`/api/support/tickets/${ticket.id}/messages`).send({ message: 'لو سمحت حد يرد' });
    expect((await view()).waitingSince).toBe(first.waitingSince);

    await team.post(`/api/admin/support/${ticket.id}/messages`).send({ message: 'أهلاً، اتفضلي' });
    expect((await view()).waitingSince).toBeNull();
    expect(await badge()).toEqual({ total: 1, waitingSince: [] });

    const asked = (await mona.post(`/api/support/tickets/${ticket.id}/messages`).send({ message: 'شكراً، وسؤال كمان' })).body.ticket;
    expect((await view()).waitingSince).toBe(asked.messages.at(-1).at); // waiting again — from this message

    await team.patch(`/api/admin/support/${ticket.id}`).send({ status: 'closed' });
    expect((await view()).waitingSince).toBeNull();
    await team.patch(`/api/admin/support/${ticket.id}`).send({ status: 'open' });
    expect((await view()).waitingSince).not.toBeNull(); // re-opened by the team: waiting on the team again
    expect((await team.get('/api/admin/support?status=open')).body.items[0].waitingSince).toBe((await view()).waitingSince);
    expect((await mona.get('/api/support/tickets')).body.items[0]).not.toHaveProperty('waitingSince'); // the team's business only
  });

  it('keeps conversations private between customers', async () => {
    const mona = await customer('01012345678');
    const sara = await customer('01112345678', 'Sara Hany');
    const { body } = await createOrder(mona);

    // Sara cannot attach Mona's order or read Mona's conversation
    expect((await sara.post('/api/support/tickets').send({ topic: 'order', orderId: body.order.id, message: 'hello there' })).status).toBe(404);
    const { body: created } = await mona.post('/api/support/tickets').send({ topic: 'other', message: 'سؤال عام' });
    expect((await sara.get(`/api/support/tickets/${created.ticket.id}`)).status).toBe(404);
    expect((await sara.post(`/api/support/tickets/${created.ticket.id}/messages`).send({ message: 'hacked?' })).status).toBe(404);
    expect((await sara.get('/api/support/tickets')).body.items).toHaveLength(0);

    // A customer session never opens the team inbox
    expect((await mona.get('/api/admin/support')).status).toBe(401);
  });

  it('acknowledges the first message automatically — once, never again', async () => {
    const mona = await customer();
    const { body } = await mona.post('/api/support/tickets').send({ topic: 'other', message: 'السلام عليكم' });
    const [first, auto] = body.ticket.messages;
    expect(first).toMatchObject({ author: 'customer', body: 'السلام عليكم' });
    expect(auto.author).toBe('system');
    expect(auto.body).toMatch(/هيرد على حضرتك/);
    expect(new Date(auto.at) > new Date(first.at)).toBe(true);

    for (const text of ['حد هنا؟', 'مستني الرد']) {
      await mona.post(`/api/support/tickets/${body.ticket.id}/messages`).send({ message: text });
    }
    const { body: after } = await mona.get(`/api/support/tickets/${body.ticket.id}`);
    expect(after.ticket.messages.map((m) => m.author)).toEqual(['customer', 'system', 'customer', 'customer']);
    // the automatic reply is not a team reply: no unread badge, lists show the customer's last words
    expect((await mona.get('/api/support/unread')).body.unread).toBe(0);
    expect((await mona.get('/api/support/tickets')).body.items[0]).toMatchObject({ preview: 'مستني الرد', lastAuthor: 'customer' });

    // a second conversation gets its own (single) acknowledgment
    const second = await mona.post('/api/support/tickets').send({ topic: 'payment', message: 'سؤال تاني' });
    expect(second.body.ticket.messages.filter((m) => m.author === 'system')).toHaveLength(1);
  });

  it('sends photos and voice notes, alone or with text', async () => {
    const { uploadAudio, deleteMedia } = await import('../src/services/storage.js');
    const mona = await customer();
    const created = await mona
      .post('/api/support/tickets')
      .field('topic', 'payment')
      .field('message', 'ده الوصل')
      .attach('images', PNG, { filename: 'receipt.png', contentType: 'image/png' })
      .attach('images', PNG, { filename: 'bag.png', contentType: 'image/png' });
    expect(created.status).toBe(201);
    const [message] = created.body.ticket.messages;
    expect(message.body).toBe('ده الوصل');
    expect(message.attachments).toHaveLength(2);
    expect(message.attachments[0]).toMatchObject({ kind: 'image', url: expect.stringMatching(/^https:/), thumbUrl: expect.any(String) });
    const id = created.body.ticket.id;

    // a voice note with nothing else, plus the waveform drawn by the player
    const voice = await mona
      .post(`/api/support/tickets/${id}/messages`)
      .field('waveform', JSON.stringify([10, 80, 45, 100]))
      .attach('voice', WAV, { filename: 'voice.webm', contentType: 'audio/webm' });
    expect(voice.status).toBe(200);
    const sent = voice.body.ticket.messages.at(-1);
    expect(sent).toMatchObject({ author: 'customer', body: '' });
    expect(sent.attachments).toEqual([{ kind: 'audio', url: expect.stringMatching(/\.mp3$/), duration: 4.2, waveform: [10, 80, 45, 100] }]);
    expect((await mona.get('/api/support/tickets')).body.items[0].preview).toBe('🎤 رسالة صوتية');

    // the team answers with a photo; the customer sees it
    const team = await adminClient(['support'], 'cs.team');
    const reply = await team.post(`/api/admin/support/${id}/messages`).attach('images', PNG, { filename: 'tracking.png', contentType: 'image/png' });
    expect(reply.status).toBe(200);
    expect(reply.body.ticket.messages.at(-1)).toMatchObject({ author: 'staff', attachments: [{ kind: 'image' }] });
    expect((await mona.get('/api/support/tickets')).body.items[0].preview).toBe('📷 صورة');

    // something that is not audio, an empty message, and a voice note longer than allowed
    const fake = await mona.post(`/api/support/tickets/${id}/messages`).attach('voice', PNG, { filename: 'voice.webm', contentType: 'audio/webm' });
    expect(fake.status).toBe(400);
    expect(fake.body.code).toBe('UNSUPPORTED_FILE');
    const nothing = await mona.post(`/api/support/tickets/${id}/messages`).field('message', '  ');
    expect(nothing.status).toBe(422);
    expect(nothing.body.errors[0]).toMatchObject({ field: 'message', message: expect.stringMatching(/فويس/) });

    uploadAudio.mockResolvedValueOnce({ publicId: 'test/long', version: 1, duration: 400, kind: 'audio' });
    const long = await mona.post(`/api/support/tickets/${id}/messages`).attach('voice', WAV, { filename: 'voice.webm', contentType: 'audio/webm' });
    expect(long.status).toBe(400);
    expect(long.body.code).toBe('FILE_TOO_LARGE');
    expect(deleteMedia).toHaveBeenCalledWith([expect.objectContaining({ publicId: 'test/long' })]);

    // too many photos in one message
    let tooMany = mona.post(`/api/support/tickets/${id}/messages`);
    for (let i = 0; i < 5; i += 1) tooMany = tooMany.attach('images', PNG, { filename: `${i}.png`, contentType: 'image/png' });
    expect((await tooMany).status).toBe(400);
  });

  it('validates support messages', async () => {
    const mona = await customer();
    const empty = await mona.post('/api/support/tickets').send({ topic: 'order', message: '   ' });
    expect(empty.status).toBe(422);
    expect(empty.body.errors[0].field).toBe('message');

    const badTopic = await mona.post('/api/support/tickets').send({ topic: 'hack', message: 'hello there' });
    expect(badTopic.status).toBe(422);

    const html = await mona.post('/api/support/tickets').send({ topic: 'website', message: '<img src=x onerror=alert(1)>الزرار مش شغال' });
    expect(html.status).toBe(201);
    expect(html.body.ticket.messages[0].body).toBe('الزرار مش شغال');
  });

  it('finds conversations by customer phone or ticket code', async () => {
    const mona = await customer();
    const { body } = await mona.post('/api/support/tickets').send({ topic: 'payment', message: 'رفعت الوصل ومش ظاهر' });
    const team = await adminClient(['support'], 'cs.team');

    expect((await team.get('/api/admin/support?q=0101234')).body.items).toHaveLength(1);
    expect((await team.get(`/api/admin/support?q=${body.ticket.code.toLowerCase()}`)).body.items).toHaveLength(1);
    expect((await team.get('/api/admin/support?q=nobody')).body.items).toHaveLength(0);
  });
});

describe('team tools', () => {
  it('global search: phone → the customer, all their orders and conversations', async () => {
    const mona = await customer();
    const first = (await createOrder(mona)).body.order;
    await createOrder(mona);
    await mona.post('/api/support/tickets').send({ topic: 'order', orderId: first.id, message: 'استفسار' });
    await customer('01198765432', 'Other Person');

    const team = await adminClient(['shipping'], 'hassan');
    const byPhone = await team.get('/api/admin/search?q=01012345678');
    expect(byPhone.status).toBe(200);
    expect(byPhone.body.customers.map((c) => c.name)).toEqual(['Mona Ali']);
    expect(byPhone.body.customers[0].ordersCount).toBe(2);
    expect(byPhone.body.orders).toHaveLength(2);
    expect(byPhone.body.tickets).toHaveLength(1);

    const byCode = await team.get(`/api/admin/search?q=${first.code}`);
    expect(byCode.body.orders.map((o) => o.code)).toEqual([first.code]);

    expect((await team.get('/api/admin/search?q=a')).body).toEqual({ customers: [], orders: [], tickets: [] });
  });

  it('reports system health — with technical details for owners only', async () => {
    const { storageStatus } = await import('../src/services/storage.js');
    storageStatus.mockResolvedValue({ state: 'misconfigured', detail: 'Invalid cloud_name Root', checkedAt: Date.now() });

    const owner = await adminClient(['owner']);
    const sorter = await adminClient(['warehouse']);
    const forOwner = (await owner.get('/api/admin/system')).body;
    const forSorter = (await sorter.get('/api/admin/system')).body;

    expect(forOwner.db.state).toBe('up');
    expect(forOwner.uploads).toMatchObject({ state: 'misconfigured', detail: 'Invalid cloud_name Root' });
    expect(forOwner.uploads.hint).toMatch(/Cloud name/); // tells the owner exactly how to fix it, in Arabic
    expect(forSorter.uploads.state).toBe('misconfigured');
    expect(forSorter.uploads.detail).toBeUndefined();
    expect(forSorter.uploads.hint).toBeUndefined();

    const health = await client().get('/api/health');
    expect(health.body).toMatchObject({ status: 'degraded', db: 'up', uploads: 'misconfigured' });
    const config = await client().get('/api/config');
    expect(config.body.uploads.available).toBe(false);

    storageStatus.mockResolvedValue({ state: 'ok', detail: '', checkedAt: Date.now() });
  });
});
