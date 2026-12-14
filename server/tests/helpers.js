import request from 'supertest';
import { createApp } from '../src/app.js';
import { Admin } from '../src/models/Admin.js';
import { hashPassword } from '../src/core/password.js';

export const app = createApp();

/**
 * A browser-like client: keeps cookies and sends the CSRF header like the React apps do.
 * `userAgent` acts as a given phone/laptop; `forwardedFor` as a given network (with an app that trusts a proxy).
 */
export function client({ userAgent, forwardedFor, target = app } = {}) {
  const agent = request.agent(target);
  const send = (method) => (url) => {
    const req = agent[method](url).set('X-Requested-With', 'XMLHttpRequest');
    if (userAgent) req.set('User-Agent', userAgent);
    if (forwardedFor) req.set('X-Forwarded-For', forwardedFor);
    return req;
  };
  return { get: send('get'), post: send('post'), patch: send('patch'), put: send('put'), delete: send('delete'), agent };
}

/** 1×1 transparent PNG — a real image. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/** 0.1 s of silence as a real WAV file — a voice note. */
export const WAV = (() => {
  const samples = 800;
  const data = samples * 2;
  const b = Buffer.alloc(44 + data);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + data, 4);
  b.write('WAVE', 8);
  b.write('fmt ', 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); // PCM
  b.writeUInt16LE(1, 22); // mono
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(data, 40);
  return b;
})();

export const SHEIN_LINK = 'https://ar.shein.com/Floral-Dress-p-12345678.html';

/** Where a test order ships (every new order has one). */
export const ADDRESS = { governorate: 'الغربية', area: 'مركز طنطا', details: 'شارع الجيش، عمارة 5، الدور التالت، شقة 12' };

/** Who the session cookie belongs to (null = signed out). */
export async function sessionUser(c, path = '/api/auth/me') {
  const res = await c.get(path);
  if (res.status !== 200) throw new Error(`${path} → ${res.status}`);
  return res.body.user;
}

export function registerCustomer(c, overrides = {}) {
  return c.post('/api/auth/register').send({ name: 'Mona Ali', phone: '01012345678', password: 'secret123', ...overrides });
}

/** One file of an order being prepared, uploaded the moment it is picked — as the page does. */
export function uploadOrderFile(c, purpose = 'receipt', { buffer, waveform } = {}) {
  const voice = purpose === 'voice';
  const req = c.post('/api/orders/uploads').field('purpose', purpose);
  if (waveform) req.field('waveform', JSON.stringify(waveform));
  return req.attach('file', buffer ?? (voice ? WAV : PNG), voice ? { filename: 'voice.wav', contentType: 'audio/wav' } : { filename: 'photo.png', contentType: 'image/png' });
}

let draftCount = 0;
export const newDraftId = () => `test-draft-${(draftCount += 1)}`;

/**
 * Places an order as the page does: the receipt is uploaded first, then the order names it and sends what the
 * customer wrote (`details`, or the links + note joined as one text). Resolves with the answer of the step that
 * failed, or of the order.
 */
export async function createOrder(c, { links = [SHEIN_LINK], note, details, images = [], voice, draftId = newDraftId(), address = ADDRESS } = {}) {
  const receipt = await uploadOrderFile(c, 'receipt');
  if (receipt.status !== 201) return receipt;
  return c.post('/api/orders').send({
    draftId,
    receipt: receipt.body.upload.id,
    details: details ?? [...links, note].filter(Boolean).join('\n'),
    images,
    ...(voice && { voice }),
    ...(address && { address }),
  });
}

/** An order from a page opened before the free text box: links typed one by one + notes, the receipt as the file. */
export function createOrderFromOlderPage(c, { links = [SHEIN_LINK], note, address = ADDRESS } = {}) {
  const req = c.post('/api/orders').field('links', JSON.stringify(links));
  if (note) req.field('note', note);
  if (address) req.field('address', JSON.stringify(address));
  return req.attach('receipt', PNG, { filename: 'receipt.png', contentType: 'image/png' });
}

let gshCount = 0;
export const newGshNumber = () => `GSH5Y8K2000${String((gshCount += 1)).padStart(4, '0')}`;

let splitters = 0;

/**
 * «مسؤول التقسيم» gives paid orders their OK — what an order needs before it can be bought on SHEIN: its products (one
 * is added if it has none), its price and riyal rate (if not priced yet), then the split confirmed.
 */
export async function splitOrders(orderIds) {
  splitters += 1;
  const splitter = await adminClient(['splitter'], `splitter-${splitters}`, 'Salma Splitter');
  for (const id of orderIds) {
    let { order } = (await splitter.get(`/api/admin/orders/${id}`)).body;
    if (!order.products.length) {
      const saved = await splitter.put(`/api/admin/orders/${id}/products`).send({ rev: order.productsRev, products: [{ link: 'https://ar.shein.com/A-p-11112222.html' }] });
      if (saved.status !== 200) throw new Error(`Split failed: ${saved.status} ${JSON.stringify(saved.body)}`);
      order = saved.body.order;
    }
    if (order.payment?.orderPriceSar == null) await splitter.put(`/api/admin/orders/${id}/pricing`).send({ orderPriceSar: 100, sarRate: 13 });
    const ok = await splitter.post(`/api/admin/orders/${id}/split/confirm`).send({ rev: order.productsRev });
    if (ok.status !== 200) throw new Error(`Split confirm failed: ${ok.status} ${JSON.stringify(ok.body)}`);
  }
}

/**
 * Paid orders bought on SHEIN as one GSH (they move to «ordered») — `buyer` holds batches:manage. Each is split and
 * confirmed first (`{ split: false }` skips it, to see the GSH refuse them). Resolves with the API's answer ({ batch, … }).
 */
export async function orderInGsh(buyer, orderIds, { split = true, ...details } = {}) {
  if (split) await splitOrders(orderIds);
  return buyer.post('/api/admin/batches').send({ numbers: [newGshNumber()], orderIds, ...details });
}

/** The bag of a GSH on its way: its tracking number, then Saudi Arabia (`owner` can do both) — ready for the warehouse. */
export async function gshToSaudi(owner, batchId) {
  const tracked = await owner.put(`/api/admin/batches/${batchId}/tracking`).send({ number: `TRK-${batchId.slice(-6)}` });
  if (tracked.status !== 200) throw new Error(`tracking → ${tracked.status} ${JSON.stringify(tracked.body)}`);
  const saudi = await owner.post(`/api/admin/batches/${batchId}/saudi`);
  if (saudi.status !== 200) throw new Error(`saudi → ${saudi.status} ${JSON.stringify(saudi.body)}`);
  return saudi;
}

export async function createAdmin({ username = 'owner', roles = ['owner'], password = 'Admin12345', name = 'Admin User' } = {}) {
  return Admin.create({ name, username, roles, passwordHash: await hashPassword(password) });
}

/** Creates an admin with the given roles and returns a signed-in client. */
export async function adminClient(roles, username = roles.join('-'), name = 'Admin User') {
  await createAdmin({ username, roles, name });
  const c = client();
  const res = await c.post('/api/admin/auth/login').send({ username, password: 'Admin12345' });
  if (res.status !== 200) throw new Error(`Admin login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return c;
}
