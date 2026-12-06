import { describe, expect, it, vi } from 'vitest';
import { classifyStorageError, uploadImage } from '../src/services/storage.js';
import { ApiError } from '../src/core/ApiError.js';
import { errorHandler } from '../src/middlewares/error.js';
import { Order } from '../src/models/Order.js';
import { ADDRESS, PNG, SHEIN_LINK, client, createOrder, registerCustomer } from './helpers.js';

async function signedInCustomer(phone = '01012345678') {
  const c = client();
  await registerCustomer(c, { phone });
  return c;
}

const sendReceipt = (c, buffer, { filename = 'receipt.png', contentType = 'image/png' } = {}) =>
  c
    .post('/api/orders')
    .field('links', JSON.stringify([SHEIN_LINK]))
    .field('address', JSON.stringify(ADDRESS))
    .attach('receipt', buffer, { filename, contentType });

describe('clear, traceable errors', () => {
  it('every error has a message, a code and a reference number', async () => {
    const res = await client().get('/api/orders');
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(res.body.message).toMatch(/[؀-ۿ]/);
    expect(res.body.requestId).toMatch(/^[0-9A-F]{10}$/);
    expect(res.headers['x-request-id']).toBe(res.body.requestId);
  });

  it('explains login problems precisely', async () => {
    const c = await signedInCustomer();
    const wrong = await client().post('/api/auth/login').send({ phone: '01012345678', password: 'wrong-pass1' });
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
    const duplicate = await registerCustomer(client(), { phone: '01012345678' });
    expect(duplicate.body.code).toBe('CONFLICT');
    expect(duplicate.body.errors[0]).toMatchObject({ field: 'phone' });
    await c.post('/api/auth/logout');
  });

  it('maps every Cloudinary failure to a precise reason', () => {
    expect(classifyStorageError({ message: 'Invalid cloud_name Root', http_code: 401 }).kind).toBe('misconfigured');
    expect(classifyStorageError({ error: { message: 'cloud_name mismatch', http_code: 401 } }).kind).toBe('misconfigured');
    expect(classifyStorageError({ message: 'Invalid Signature 1a2b', http_code: 401 }).kind).toBe('misconfigured');
    expect(classifyStorageError({ message: 'getaddrinfo ENOTFOUND api.cloudinary.com', code: 'ENOTFOUND' }).kind).toBe('unreachable');
    expect(classifyStorageError({ message: 'Request Timeout', http_code: 499 }).kind).toBe('unreachable');
    expect(classifyStorageError({ message: 'Rate Limit Exceeded', http_code: 420 }).kind).toBe('busy');
    expect(classifyStorageError({ message: 'Invalid image file', http_code: 400 }).kind).toBe('rejected');
    expect(classifyStorageError({ message: 'Something odd', http_code: 500 }).kind).toBe('failed');
  });

  it('tells the customer when image uploads are down (and keeps nothing half-saved)', async () => {
    const c = await signedInCustomer();
    uploadImage.mockRejectedValueOnce(
      new ApiError(503, 'رفع الصور واقف مؤقتاً بسبب مشكلة في إعدادات السيرفر عندنا', undefined, 'UPLOAD_MISCONFIGURED'),
    );
    const res = await createOrder(c);
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('UPLOAD_MISCONFIGURED');
    expect(res.body.requestId).toBeTruthy();
    expect(await Order.countDocuments()).toBe(0);
  });

  it('accepts iPhone HEIC photos even when the browser does not declare a type', async () => {
    const c = await signedInCustomer();
    const heic = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18]),
      Buffer.from('ftypheic', 'ascii'),
      Buffer.from([0x00, 0x00, 0x00, 0x00]),
      Buffer.from('mif1heic', 'ascii'),
      Buffer.alloc(64),
    ]);
    const res = await sendReceipt(c, heic, { filename: 'IMG_0042.HEIC', contentType: 'application/octet-stream' });
    expect(res.status).toBe(201);
  });

  it.each([
    ['a PDF receipt', Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj'), 'receipt.pdf', 'application/pdf', /PDF/],
    ['a GIF', Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00', 'binary'), 'receipt.gif', 'image/gif', /GIF/],
    ['an empty file', Buffer.alloc(0), 'receipt.png', 'image/png', /فاضي|ارفع/],
  ])('rejects %s with a specific explanation', async (_label, buffer, filename, contentType, pattern) => {
    const c = await signedInCustomer();
    const res = await sendReceipt(c, buffer, { filename, contentType });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(pattern);
    expect(uploadImage).not.toHaveBeenCalled();
  });

  it('rejects images over the size limit before uploading anything', async () => {
    const c = await signedInCustomer();
    const big = Buffer.concat([PNG, Buffer.alloc(9 * 1024 * 1024)]);
    const res = await sendReceipt(c, big);
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('FILE_TOO_LARGE');
    expect(uploadImage).not.toHaveBeenCalled();
  });

  it('turns a database outage into a clear "try again" message', () => {
    const err = new Error('Server selection timed out after 5000 ms');
    err.name = 'MongooseServerSelectionError';
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    errorHandler(err, { id: 'ABC123', log: { error: vi.fn() } }, res, () => {});
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'DB_UNAVAILABLE', requestId: 'ABC123' }));
  });
});

describe('many customers at the same time', () => {
  it('handles simultaneous orders from several customers without mixing anything up', async () => {
    const customers = await Promise.all(['01011111111', '01122222222', '01233333333', '01544444444', '01055555555'].map(signedInCustomer));

    const results = await Promise.all(customers.flatMap((c) => Array.from({ length: 4 }, () => createOrder(c))));
    expect(results.every((r) => r.status === 201)).toBe(true);

    const codes = results.map((r) => r.body.order.code);
    expect(new Set(codes).size).toBe(20); // every order got its own code

    for (const c of customers) {
      const { body } = await c.get('/api/orders');
      expect(body.total).toBe(4);
      expect(body.counts.active).toBe(4);
    }
  });
});
