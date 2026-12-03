import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Customer } from '../src/models/Customer.js';
import { app, client, registerCustomer, sessionUser } from './helpers.js';

describe('customer authentication', () => {
  it('registers with an Egyptian number typed any way and stores it normalized + hashed', async () => {
    const c = client();
    const res = await registerCustomer(c, { phone: '٠١٠١٢٣٤٥٦٧٨', name: '  منى   علي ' });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'منى علي', phone: '+201012345678' });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);

    const cookie = res.headers['set-cookie'].join(';');
    expect(cookie).toMatch(/(^|;)\s*session=/);
    expect(cookie).toMatch(/HttpOnly/i);

    const stored = await Customer.findOne({ phone: '+201012345678' }).select('+passwordHash').lean();
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    expect(stored.passwordHash).not.toContain('secret123');

    const me = await c.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.phone).toBe('+201012345678');
  });

  it('refuses the same number twice, even when written differently', async () => {
    await registerCustomer(client(), { phone: '01012345678' });
    const res = await registerCustomer(client(), { phone: '+20 101 234 5678' });
    expect(res.status).toBe(409);
    expect(res.body.errors[0].field).toBe('phone');
  });

  it('validates input with clear Arabic messages', async () => {
    const res = await registerCustomer(client(), { phone: '01312345678', password: '12345678', name: 'x' });
    expect(res.status).toBe(422);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'phone', 'password']));
    expect(res.body.message).toMatch(/[؀-ۿ]/);
  });

  it('blocks NoSQL-injection payloads and unknown fields', async () => {
    const c = client();
    await registerCustomer(c);

    const injection = await c.post('/api/auth/login').send({ phone: { $ne: null }, password: { $ne: null } });
    expect(injection.status).toBe(422);

    const extra = await registerCustomer(client(), { phone: '01112345678', isActive: false, tokenVersion: 99 });
    expect(extra.status).toBe(422);
  });

  it('returns the same error for an unknown number and a wrong password', async () => {
    await registerCustomer(client());
    const wrong = await client().post('/api/auth/login').send({ phone: '01012345678', password: 'wrong-pass1' });
    const unknown = await client().post('/api/auth/login').send({ phone: '01198765432', password: 'wrong-pass1' });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('stops password guessing after 5 wrong passwords from the same network', async () => {
    await registerCustomer(client());
    for (let i = 0; i < 5; i += 1) {
      await client().post('/api/auth/login').send({ phone: '01012345678', password: `wrong-pass${i}` });
    }
    const res = await client().post('/api/auth/login').send({ phone: '01012345678', password: 'secret123' });
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('TOO_MANY_ATTEMPTS');
  });

  it('logs in and out', async () => {
    await registerCustomer(client());
    const c = client();

    expect(await sessionUser(c)).toBeNull(); // visitors get null, not an error

    const login = await c.post('/api/auth/login').send({ phone: '1012345678', password: 'secret123' });
    expect(login.status).toBe(200);
    expect((await sessionUser(c)).phone).toBe('+201012345678');

    await c.post('/api/auth/logout');
    expect(await sessionUser(c)).toBeNull();
    expect((await c.get('/api/orders')).status).toBe(401);
  });

  it('rejects state-changing requests without the CSRF header', async () => {
    const res = await request(app).post('/api/auth/login').send({ phone: '01012345678', password: 'secret123' });
    expect(res.status).toBe(403);
  });

  it('changing the password signs out every other device', async () => {
    const phoneA = client();
    await registerCustomer(phoneA);
    const laptop = client();
    await laptop.post('/api/auth/login').send({ phone: '01012345678', password: 'secret123' });

    const change = await phoneA.patch('/api/auth/password').send({ currentPassword: 'secret123', newPassword: 'n3w-secret-pass' });
    expect(change.status).toBe(200);

    expect(await sessionUser(phoneA)).not.toBeNull();
    expect(await sessionUser(laptop)).toBeNull();
    expect((await laptop.get('/api/orders')).status).toBe(401);
  });

  it('a customer session can never open the admin dashboard', async () => {
    const c = client();
    await registerCustomer(c);
    expect((await c.get('/api/admin/orders')).status).toBe(401);
  });
});
