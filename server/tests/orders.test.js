import { describe, expect, it } from 'vitest';
import { ADDRESS_MISSING, ORDER_LIMITS, ORDER_NEEDS_PRODUCTS, ORDER_UPLOADS } from '@3allmoda/shared';
import { deleteMedia, uploadAudio, uploadImage } from '../src/services/storage.js';
import { Order } from '../src/models/Order.js';
import { OrderUpload } from '../src/models/OrderUpload.js';
import { sweepExpiredOrderUploads } from '../src/modules/orders/uploads.service.js';
import {
  ADDRESS,
  PNG,
  SHEIN_LINK,
  WAV,
  adminClient,
  client,
  createOrder,
  createOrderFromOlderPage,
  gshToSaudi,
  newDraftId,
  orderInGsh,
  registerCustomer,
  uploadOrderFile,
} from './helpers.js';

async function signedInCustomer(phone = '01012345678') {
  const c = client();
  await registerCustomer(c, { phone });
  return c;
}

const BAG = 'https://onelink.shein.com/14/abc123';
const HOUR = 60 * 60 * 1000;

describe('customer orders', () => {
  it('sends an order in one go: the receipt was uploaded already, and the SHEIN links of what the customer wrote become the order links', async () => {
    const c = await signedInCustomer();
    const receipt = await uploadOrderFile(c, 'receipt');
    expect(receipt.status).toBe(201);
    expect(receipt.body.upload).toMatchObject({ purpose: 'receipt', url: expect.stringContaining('https://'), thumbUrl: expect.stringContaining('https://') });

    const res = await c.post('/api/orders').send({
      address: ADDRESS,
      draftId: newDraftId(),
      receipt: receipt.body.upload.id,
      details: `${BAG}\nعايز الفستان الأسود <b>مقاس M</b>\nar.shein.com/Floral-Dress-p-12345678.html و https://evil.com/x\n${BAG}`,
    });

    expect(res.status).toBe(201);
    const { order } = res.body;
    expect(order.code).toMatch(/^3M-[2-9A-HJ-NP-Z]{6}$/);
    expect(order.status).toBe('pending');
    expect(order.links).toEqual([BAG, SHEIN_LINK]); // SHEIN only, cleaned, each once — never the other address
    expect(order.request).toEqual({
      text: `${BAG}\nعايز الفستان الأسود مقاس M\nar.shein.com/Floral-Dress-p-12345678.html و https://evil.com/x\n${BAG}`,
      images: [],
      voice: null,
    });
    expect(order.receipt.url).toContain('https://');
    expect(order.timeline).toHaveLength(1);
    expect(uploadImage).toHaveBeenCalledOnce();
    expect(await OrderUpload.countDocuments()).toBe(0); // the file now belongs to the order
  });

  it('every order says where to ship it — governorate, markaz or city, and the rest in detail, all required — and the next order starts with it', async () => {
    const c = await signedInCustomer();
    const owner = await adminClient(['owner']);

    const missing = await createOrder(c, { address: null });
    expect(missing.status).toBe(422);
    expect(missing.body.errors).toEqual([{ field: 'address', message: ADDRESS_MISSING }]);

    const invalid = await createOrder(c, { address: { governorate: 'Cairo', area: ' ', details: 'شارع' } });
    expect(invalid.status).toBe(422);
    expect(invalid.body.errors.map((error) => error.field).sort()).toEqual(['address.area', 'address.details', 'address.governorate']);

    const sent = await createOrder(c, { address: { governorate: 'الغربية', area: ' مركز   طنطا ', details: 'شارع الجيش،\nعمارة 5 — الدور التالت <b>شقة 12</b>' } });
    expect(sent.status).toBe(201);
    const address = { governorate: 'الغربية', area: 'مركز طنطا', details: 'شارع الجيش،\nعمارة 5 — الدور التالت شقة 12' };
    expect(sent.body.order.address).toEqual(address);
    expect((await owner.get(`/api/admin/orders/${sent.body.order.id}`)).body.order.address).toEqual(address);
    expect((await c.get('/api/auth/me')).body.user.address).toEqual(address); // the next order starts with it

    // another address for the next order: that order keeps it, the earlier one keeps its own
    const other = { governorate: 'القاهرة', area: 'مدينة نصر', details: 'عباس العقاد، عمارة 20، الدور الخامس' };
    const next = await createOrder(c, { address: other });
    expect(next.body.order.address).toEqual(other);
    expect((await c.get(`/api/orders/${sent.body.order.id}`)).body.order.address).toEqual(address);
    expect((await c.get('/api/auth/me')).body.user.address).toEqual(other);

    // a page opened before the address existed is told to refresh (its draft is kept on the device)
    const older = await createOrderFromOlderPage(c, { address: null });
    expect(older.status).toBe(422);
    expect(older.body.message).toBe(ADDRESS_MISSING);
  });

  it('the customer changes what they asked for until the payment is confirmed, and the address until the order reaches the warehouse', async () => {
    const c = await signedInCustomer();
    const owner = await adminClient(['owner']);
    const { order } = (await createOrder(c)).body;
    expect(order.editable).toEqual({ request: true, address: true });

    // the request: new links and what they want under them (the SHEIN links of the order follow)
    const newText = 'https://onelink.shein.com/14/new-bag\nعايزة الجاكيت الأسود مقاس L بس';
    const edited = await c.patch(`/api/orders/${order.id}/request`).send({ details: newText });
    expect(edited.status).toBe(200);
    expect(edited.body.order).toMatchObject({ links: ['https://onelink.shein.com/14/new-bag'], request: { text: newText } });
    const nothing = await c.patch(`/api/orders/${order.id}/request`).send({ details: 'من غير لينك' });
    expect(nothing.status).toBe(422);
    expect(nothing.body.errors).toEqual([{ field: 'details', message: ORDER_NEEDS_PRODUCTS }]);

    // the address (the next order starts with it too)
    const moved = { governorate: 'المنوفية', area: 'شبين الكوم', details: 'شارع جمال عبد الناصر، عمارة 3، الدور الأول' };
    const readdressed = await c.patch(`/api/orders/${order.id}/address`).send({ address: moved });
    expect(readdressed.status).toBe(200);
    expect(readdressed.body.order.address).toEqual(moved);
    expect((await c.get('/api/auth/me')).body.user.address).toEqual(moved);
    const team = (await owner.get(`/api/admin/orders/${order.id}`)).body.order;
    expect(team.requestEditedAt).toEqual(expect.any(String)); // the team sees that the customer changed it
    expect(team.addressEditedAt).toEqual(expect.any(String));

    // the payment is confirmed: the request is final, the address still moves
    await owner.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 1000 });
    const locked = await c.patch(`/api/orders/${order.id}/request`).send({ details: SHEIN_LINK });
    expect(locked.status).toBe(409);
    expect(locked.body.code).toBe('ORDER_LOCKED');
    expect((await c.patch(`/api/orders/${order.id}/address`).send({ address: ADDRESS })).status).toBe(200);

    // bought on SHEIN: for the customer it is still «تم التحقق من الدفع», and the address can still change
    const { batch } = (await orderInGsh(owner, [order.id])).body;
    const mine = (await c.get(`/api/orders/${order.id}`)).body.order;
    expect(mine).toMatchObject({ status: 'payment_verified', editable: { request: false, address: true } });
    expect(mine.timeline.map((step) => step.status)).toEqual(['pending', 'payment_verified']);
    expect((await c.get('/api/orders')).body.items[0].status).toBe('payment_verified');
    expect((await owner.get(`/api/admin/orders/${order.id}`)).body.order.status).toBe('ordered');

    // in the warehouse: nothing changes any more
    await gshToSaudi(owner, batch.id);
    await owner.post(`/api/admin/batches/${batch.id}/arrive`).send({});
    const late = await c.patch(`/api/orders/${order.id}/address`).send({ address: moved });
    expect(late.status).toBe(409);
    expect((await c.get(`/api/orders/${order.id}`)).body.order.editable).toEqual({ request: false, address: false });

    // never someone else's order
    const other = await signedInCustomer('01099998888');
    expect((await other.patch(`/api/orders/${order.id}/address`).send({ address: moved })).status).toBe(404);
  });

  it('takes photos and a voice note with the order — they can replace the link — and the whole team sees them (never the receipt without finance)', async () => {
    const c = await signedInCustomer();
    const receipt = (await uploadOrderFile(c, 'receipt')).body.upload;
    const photos = [(await uploadOrderFile(c, 'image')).body.upload, (await uploadOrderFile(c, 'image')).body.upload];
    const voice = await uploadOrderFile(c, 'voice', { waveform: [5, 60, 100, 20] });
    expect(voice.status).toBe(201);
    expect(voice.body.upload).toMatchObject({ purpose: 'voice', duration: 4.2, waveform: [5, 60, 100, 20], thumbUrl: null });
    expect(uploadAudio).toHaveBeenCalledWith(expect.any(Buffer), { folder: 'orders/voice' });

    const res = await c.post('/api/orders').send({
      address: ADDRESS,
      draftId: newDraftId(),
      receipt: receipt.id,
      images: photos.map((photo) => photo.id),
      voice: voice.body.upload.id,
    });
    expect(res.status).toBe(201);
    expect(res.body.order.links).toEqual([]);
    expect(res.body.order.request).toMatchObject({
      text: '',
      images: [{ url: expect.any(String), thumbUrl: expect.any(String) }, { url: expect.any(String), thumbUrl: expect.any(String) }],
      voice: { url: expect.stringContaining('.mp3'), duration: 4.2, waveform: [5, 60, 100, 20] },
    });

    const sorter = await adminClient(['warehouse']);
    const seen = (await sorter.get(`/api/admin/orders/${res.body.order.id}`)).body.order;
    expect(seen.request.images).toHaveLength(2);
    expect(seen.request.voice.duration).toBe(4.2);
    expect(seen.receipt).toBeNull();

    const row = (await sorter.get('/api/admin/orders')).body.items[0];
    expect(row).toMatchObject({ linksCount: 0, imagesCount: 2, hasVoice: true });
    expect((await c.get('/api/orders')).body.items[0]).toMatchObject({ imagesCount: 2, hasVoice: true });
  });

  it(`takes up to ${ORDER_LIMITS.maxRequestImages} photos and a voice note of up to 4 minutes (support messages stay at 2)`, async () => {
    const c = await signedInCustomer();
    const receipt = (await uploadOrderFile(c, 'receipt')).body.upload.id;
    const images = [];
    for (let i = 0; i <= ORDER_LIMITS.maxRequestImages; i += 1) images.push((await uploadOrderFile(c, 'image')).body.upload.id);

    // a long voice note goes with an order…
    uploadAudio.mockResolvedValueOnce({ publicId: 'test/orders/voice/long', version: 1, format: 'webm', duration: ORDER_LIMITS.maxVoiceSeconds - 2, kind: 'audio' });
    const voice = await uploadOrderFile(c, 'voice');
    expect(voice.status).toBe(201);
    expect(voice.body.upload.duration).toBe(ORDER_LIMITS.maxVoiceSeconds - 2);

    // …longer than that is refused, and its copy deleted
    uploadAudio.mockResolvedValueOnce({ publicId: 'test/orders/voice/too-long', version: 1, format: 'webm', duration: ORDER_LIMITS.maxVoiceSeconds + 30, kind: 'audio' });
    const tooLong = await uploadOrderFile(c, 'voice');
    expect(tooLong.status).toBe(400);
    expect(tooLong.body).toMatchObject({ code: 'FILE_TOO_LARGE', message: 'الفويس طويل — أقصى مدة 4 دقايق' });
    expect(deleteMedia).toHaveBeenCalledWith([expect.objectContaining({ publicId: 'test/orders/voice/too-long' })]);

    const tooMany = await c.post('/api/orders').send({ address: ADDRESS, draftId: newDraftId(), receipt, details: SHEIN_LINK, images });
    expect(tooMany.status).toBe(422);
    expect(tooMany.body.errors).toEqual([{ field: 'images', message: `أقصى عدد ${ORDER_LIMITS.maxRequestImages} صور في الطلب` }]);

    const sent = await c.post('/api/orders').send({ address: ADDRESS, draftId: newDraftId(), receipt, images: images.slice(1), voice: voice.body.upload.id });
    expect(sent.status).toBe(201);
    expect(sent.body.order.request.images).toHaveLength(ORDER_LIMITS.maxRequestImages);
    expect(sent.body.order.request.voice.duration).toBe(ORDER_LIMITS.maxVoiceSeconds - 2);

    // the same length in a support message is still too long there
    const { ticket } = (await c.post('/api/support/tickets').send({ topic: 'other', message: 'عندي سؤال' })).body;
    uploadAudio.mockResolvedValueOnce({ publicId: 'test/support/voice/long', version: 1, format: 'webm', duration: ORDER_LIMITS.maxVoiceSeconds - 2, kind: 'audio' });
    const message = await c.post(`/api/support/tickets/${ticket.id}/messages`).attach('voice', WAV, { filename: 'voice.webm', contentType: 'audio/webm' });
    expect(message.status).toBe(400);
    expect(message.body).toMatchObject({ code: 'FILE_TOO_LARGE', message: 'الفويس طويل — أقصى مدة 2 دقايق' });
  });

  it('needs something that says what to buy: a SHEIN link, a photo or a voice note', async () => {
    const c = await signedInCustomer();
    const receipt = (await uploadOrderFile(c, 'receipt')).body.upload.id;

    for (const details of ['عايز الفستان الأسود', 'https://evil.com/shein.com', 'javascript:alert(1)', undefined]) {
      const res = await c.post('/api/orders').send({ address: ADDRESS, draftId: newDraftId(), receipt, details });
      expect(res.status, details).toBe(422);
      expect(res.body.errors, details).toEqual([{ field: 'details', message: ORDER_NEEDS_PRODUCTS }]);
    }
    expect(await Order.countDocuments()).toBe(0);

    // the receipt was never taken: the same file goes with the corrected order
    const fixed = await c.post('/api/orders').send({ address: ADDRESS, draftId: newDraftId(), receipt, details: SHEIN_LINK });
    expect(fixed.status).toBe(201);
  });

  it('requires the receipt', async () => {
    const c = await signedInCustomer();
    const res = await c.post('/api/orders').send({ address: ADDRESS, draftId: newDraftId(), details: SHEIN_LINK });
    expect(res.status).toBe(422);
    expect(res.body.errors).toEqual([{ field: 'receipt', message: 'ارفع صورة وصل الدفع' }]);
  });

  it('the same order sent twice — a double tap, or again after the answer got lost — is made once', async () => {
    const c = await signedInCustomer();
    const receipt = (await uploadOrderFile(c, 'receipt')).body.upload.id;
    const draft = { address: ADDRESS, draftId: newDraftId(), receipt, details: SHEIN_LINK };

    const [first, second] = await Promise.all([c.post('/api/orders').send(draft), c.post('/api/orders').send(draft)]);
    expect([first.status, second.status].sort()).toEqual([200, 201]);
    expect(first.body.order.id).toBe(second.body.order.id);

    const again = await c.post('/api/orders').send(draft);
    expect(again.status).toBe(200);
    expect(again.body.order.id).toBe(first.body.order.id);
    expect(await Order.countDocuments()).toBe(1);
  });

  it("an order only takes the customer's own files, each for what it was uploaded for, and never a file another order took", async () => {
    const mona = await signedInCustomer('01012345678');
    const sara = await signedInCustomer('01112345678');
    const monaReceipt = (await uploadOrderFile(mona, 'receipt')).body.upload.id;
    const monaPhoto = (await uploadOrderFile(mona, 'image')).body.upload.id;

    const stolen = await sara.post('/api/orders').send({ address: ADDRESS, draftId: newDraftId(), receipt: monaReceipt, details: SHEIN_LINK });
    expect(stolen.status).toBe(422);
    expect(stolen.body).toMatchObject({ code: 'UPLOAD_MISSING', errors: [{ field: 'receipt' }] });

    const mixedUp = await mona.post('/api/orders').send({ address: ADDRESS, draftId: newDraftId(), receipt: monaPhoto, details: SHEIN_LINK });
    expect(mixedUp.body).toMatchObject({ code: 'UPLOAD_MISSING', errors: [{ field: 'receipt', message: expect.stringMatching(/ارفعها تاني/) }] });

    const gone = await mona.post('/api/orders').send({
      address: ADDRESS,
      draftId: newDraftId(),
      receipt: monaReceipt,
      images: [monaPhoto, '0'.repeat(24)],
      details: SHEIN_LINK,
    });
    expect(gone.body.errors).toEqual([{ field: 'images.1', message: 'صورة من صورك مبقتش موجودة عندنا — ارفعها تاني' }]);

    expect((await mona.post('/api/orders').send({ address: ADDRESS, draftId: newDraftId(), receipt: monaReceipt, images: [monaPhoto] })).status).toBe(201);
    const reused = await mona.post('/api/orders').send({ address: ADDRESS, draftId: newDraftId(), receipt: monaReceipt, details: SHEIN_LINK });
    expect(reused.body.code).toBe('UPLOAD_MISSING');
    expect(await Order.countDocuments()).toBe(1);
  });

  it('checks every file for what it really is', async () => {
    const c = await signedInCustomer();
    const script = Buffer.from('<?php system($_GET["c"]); ?>');
    expect((await uploadOrderFile(c, 'image', { buffer: script })).status).toBe(400);
    expect((await uploadOrderFile(c, 'receipt', { buffer: script })).status).toBe(400);
    expect((await uploadOrderFile(c, 'voice', { buffer: PNG })).body.code).toBe('UNSUPPORTED_FILE'); // a photo is not a voice note
    expect((await uploadOrderFile(c, 'pdf')).status).toBe(422);
    expect((await c.post('/api/orders/uploads').field('purpose', 'image')).body.code).toBe('FILE_REQUIRED');
    expect(uploadImage).not.toHaveBeenCalled();
    expect(await OrderUpload.countDocuments()).toBe(0);
  });

  it('a file taken off the page is deleted at once — only by its owner', async () => {
    const mona = await signedInCustomer('01012345678');
    const sara = await signedInCustomer('01112345678');
    const photo = (await uploadOrderFile(mona, 'image')).body.upload.id;

    expect((await sara.delete(`/api/orders/uploads/${photo}`)).status).toBe(204);
    expect(await OrderUpload.countDocuments()).toBe(1);
    expect(deleteMedia).not.toHaveBeenCalled();

    expect((await mona.delete(`/api/orders/uploads/${photo}`)).status).toBe(204);
    expect(await OrderUpload.countDocuments()).toBe(0);
    expect(deleteMedia).toHaveBeenCalledWith([{ kind: 'image', publicId: expect.stringContaining('orders/products') }]);
  });

  it('files never sent are deleted after a day — a file an order took is kept', async () => {
    const c = await signedInCustomer();
    const abandoned = (await uploadOrderFile(c, 'voice')).body.upload.id;
    const fresh = (await uploadOrderFile(c, 'image')).body.upload.id;
    const draftId = newDraftId();
    expect((await createOrder(c, { draftId })).status).toBe(201);
    // a request that stopped right after making its order left this entry behind
    const customer = (await c.get('/api/auth/me')).body.user.id;
    const leftBehind = await OrderUpload.create({ customer, purpose: 'receipt', media: { publicId: 'kept-by-order' }, claimedBy: draftId });
    const dayAgo = new Date(Date.now() - (ORDER_UPLOADS.keepHours + 1) * HOUR);
    await OrderUpload.updateMany({ _id: { $in: [abandoned, leftBehind._id] } }, { $set: { createdAt: dayAgo } });
    deleteMedia.mockClear();

    expect(await sweepExpiredOrderUploads({ force: true })).toBe(1);
    expect(deleteMedia).toHaveBeenCalledWith([{ kind: 'audio', publicId: expect.stringContaining('orders/voice') }]);
    expect((await OrderUpload.find().lean()).map((upload) => String(upload._id))).toEqual([fresh]);
  });

  it('caps the files uploaded and never sent', async () => {
    const c = await signedInCustomer();
    const customer = (await c.get('/api/auth/me')).body.user.id;
    await OrderUpload.insertMany(Array.from({ length: ORDER_UPLOADS.maxPending }, () => ({ customer, purpose: 'image', media: { publicId: 'x' } })));
    const res = await uploadOrderFile(c, 'image');
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('TOO_MANY_UPLOADS');
  });

  it('a page opened before the update still sends its order (links typed one by one, notes, the receipt as the file)', async () => {
    const c = await signedInCustomer();
    const res = await createOrderFromOlderPage(c, {
      links: ['ar.shein.com/Floral-Dress-p-12345678.html', SHEIN_LINK, BAG],
      note: '<b>مقاس M</b> لو سمحت',
    });
    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({ links: [SHEIN_LINK, BAG], note: 'مقاس M لو سمحت', request: null });
    expect(res.body.order.receipt.url).toContain('https://');
  });

  it.each([
    ['javascript:alert(document.cookie)'],
    ['https://evil.com/shein.com'],
    ['https://shein.com.evil.io/p'],
    ['https://user:pass@ar.shein.com/x'],
    ['https://ar.shein.com/"><script>alert(1)</script>'],
  ])('a page opened before the update: rejects the link %s', async (link) => {
    const c = await signedInCustomer();
    const res = await createOrderFromOlderPage(c, { links: [link] });
    expect(res.status).toBe(422);
    expect(uploadImage).not.toHaveBeenCalled();
  });

  it('a page opened before the update: rejects a fake image', async () => {
    const c = await signedInCustomer();
    const res = await c
      .post('/api/orders')
      .field('links', JSON.stringify([SHEIN_LINK]))
      .attach('receipt', Buffer.from('<?php system($_GET["c"]); ?>'), { filename: 'receipt.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(uploadImage).not.toHaveBeenCalled();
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
