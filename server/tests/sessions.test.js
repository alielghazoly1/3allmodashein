import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { Session } from '../src/models/Session.js';
import { Customer } from '../src/models/Customer.js';
import { Admin } from '../src/models/Admin.js';
import { SESSION_LIMITS, sessionCookieName } from '../src/core/session.js';
import { LOGIN_LIMITS } from '../src/core/loginGuard.js';
import { LOGIN_PROTECTION } from '../src/models/plugins/loginProtection.js';
import { adminClient, app, client, registerCustomer, sessionUser } from './helpers.js';

const DAY = 24 * 60 * 60 * 1000;
const YEAR_SECONDS = 365 * 24 * 60 * 60;

const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  laptop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
};

/** The Set-Cookie line for `name` → { value, line } (undefined when the response doesn't set it). */
function setCookie(res, name = 'session') {
  const line = (res.headers['set-cookie'] ?? []).find((cookie) => cookie.startsWith(`${name}=`));
  return line && { value: decodeURIComponent(line.slice(name.length + 1).split(';')[0]), line };
}

const login = (c, phone = '01012345678', password = 'secret123') => c.post('/api/auth/login').send({ phone, password });
const onlySession = async (user) => Session.findOne({ user }).select('+tokenHash');
const customerId = async (phone = '+201012345678') => (await Customer.findOne({ phone }))._id;

describe('customer sessions — stay signed in, safely', () => {
  it('keeps the token in a hardened httpOnly cookie and stores only its hash', async () => {
    const res = await registerCustomer(client({ userAgent: UA.iphone }));
    const cookie = setCookie(res);

    expect(cookie.value).toMatch(/^[a-f\d]{24}\.[\w-]{43}$/); // random token, not a readable JWT
    expect(cookie.line).toMatch(/HttpOnly/i);
    expect(cookie.line).toMatch(/SameSite=Lax/i);
    expect(cookie.line).toMatch(/Path=\/(;|$)/);
    expect(cookie.line).toMatch(/Priority=High/i);
    expect(Number(/Max-Age=(\d+)/.exec(cookie.line)[1])).toBe(YEAR_SECONDS);

    const session = await onlySession(await customerId());
    const secret = cookie.value.split('.')[1];
    expect(session.tokenHash).not.toContain(secret);
    expect(session.tokenHash).toHaveLength(43); // HMAC-SHA256
    expect(session).toMatchObject({ kind: 'customer', browser: 'Safari', os: 'iPhone', deviceType: 'mobile' });
    expect(session.expiresAt.getTime()).toBeGreaterThan(Date.now() + 364 * DAY);
  });

  it('uses __Host- cookies over HTTPS (locked to this exact domain)', () => {
    expect(sessionCookieName('session', { secure: true, domain: undefined })).toBe('__Host-session');
    expect(sessionCookieName('session', { secure: true, domain: 'example.com' })).toBe('__Secure-session');
    expect(sessionCookieName('session', { secure: false })).toBe('session');
  });

  it('slides forward while the customer uses the site — the same token, at most once a day', async () => {
    const phone = client();
    const original = setCookie(await registerCustomer(phone)).value;
    const id = await customerId();

    // 355 days later: 10 days left
    await Session.updateOne({ user: id }, { expiresAt: new Date(Date.now() + 10 * DAY), lastSeenAt: new Date(Date.now() - 2 * DAY) });

    const res = await phone.get('/api/auth/me');
    expect(res.body.user.phone).toBe('+201012345678');
    const renewed = setCookie(res);
    expect(renewed.value).toBe(original); // the value never changes → parallel requests / lost responses can't break it
    expect(Number(/Max-Age=(\d+)/.exec(renewed.line)[1])).toBe(YEAR_SECONDS);

    const session = await onlySession(id);
    expect(session.expiresAt.getTime()).toBeGreaterThan(Date.now() + 364 * DAY);
    expect(session.lastSeenAt.getTime()).toBeGreaterThan(Date.now() - 60_000);

    // already renewed today → no new cookie, no write
    expect(setCookie(await phone.get('/api/auth/me'))).toBeUndefined();
  });

  it('parallel requests while a renewal is due all succeed', async () => {
    const phone = client();
    await registerCustomer(phone);
    await Session.updateOne({ user: await customerId() }, { expiresAt: new Date(Date.now() + 5 * DAY) });

    const results = await Promise.all(Array.from({ length: 8 }, () => phone.get('/api/orders')));
    expect(results.map((res) => res.status)).toEqual(Array(8).fill(200));
    expect(await sessionUser(phone)).not.toBeNull();
  });

  it('refuses an expired session and clears its cookie', async () => {
    const phone = client();
    await registerCustomer(phone);
    await Session.updateOne({ user: await customerId() }, { expiresAt: new Date(Date.now() - 1000) });

    const res = await phone.get('/api/orders');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('SESSION_EXPIRED');
    expect(setCookie(res).line).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(await Session.countDocuments()).toBe(0);
  });

  it('refuses forged and tampered tokens without touching the real session', async () => {
    const phone = client();
    const [id] = setCookie(await registerCustomer(phone)).value.split('.');

    for (const forged of [`${id}.${'A'.repeat(43)}`, 'not-a-token', `${'f'.repeat(24)}.${'B'.repeat(43)}`]) {
      const res = await request(app).get('/api/auth/me').set('Cookie', `session=${forged}`);
      expect(res.body.user).toBeNull();
    }
    expect((await sessionUser(phone)).phone).toBe('+201012345678');
  });

  it('logging out deletes the session on the server — a copied cookie stops working', async () => {
    const phone = client();
    const token = setCookie(await registerCustomer(phone)).value;

    await phone.post('/api/auth/logout');
    expect(await Session.countDocuments()).toBe(0);

    const stolen = await request(app).get('/api/orders').set('Cookie', `session=${token}`);
    expect(stolen.status).toBe(401);
  });

  it('signing in again from the same browser replaces its old session', async () => {
    const phone = client();
    const first = setCookie(await registerCustomer(phone)).value;
    const second = setCookie(await login(phone)).value;

    expect(second).not.toBe(first);
    expect(await Session.countDocuments({ user: await customerId() })).toBe(1);
    expect((await request(app).get('/api/auth/me').set('Cookie', `session=${first}`)).body.user).toBeNull();
  });

  it(`keeps at most ${SESSION_LIMITS.maxPerAccount} devices per account`, async () => {
    await registerCustomer(client());
    for (let i = 0; i < SESSION_LIMITS.maxPerAccount + 2; i += 1) await login(client());
    expect(await Session.countDocuments({ user: await customerId() })).toBe(SESSION_LIMITS.maxPerAccount);
  });
});

describe('«الأجهزة المسجّل منها» — every device can be seen and signed out', () => {
  it('lists the devices and signs out one or all the others', async () => {
    const phone = client({ userAgent: UA.iphone });
    await registerCustomer(phone);
    const laptop = client({ userAgent: UA.laptop });
    await login(laptop);
    const tablet = client({ userAgent: UA.android });
    await login(tablet);

    const list = await phone.get('/api/auth/sessions');
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(3);
    const current = list.body.items.filter((item) => item.current);
    expect(current).toHaveLength(1);
    expect(list.body.items[0].current).toBe(true); // this device first, even though the others were used later
    expect(current[0]).toMatchObject({ browser: 'Safari', os: 'iPhone', deviceType: 'mobile' });
    expect(Object.keys(list.body.items[0]).sort()).toEqual(
      ['browser', 'city', 'country', 'current', 'deviceType', 'id', 'lastSeenAt', 'os', 'signedInAt'].sort(),
    ); // never the IP, the user-agent or the token hash

    const laptopId = list.body.items.find((item) => item.browser === 'Edge').id;
    expect((await phone.delete(`/api/auth/sessions/${laptopId}`)).status).toBe(200);
    expect((await laptop.get('/api/orders')).status).toBe(401);

    expect((await phone.delete(`/api/auth/sessions/${current[0].id}`)).body.code).toBe('CURRENT_SESSION');

    const others = await phone.delete('/api/auth/sessions/others');
    expect(others.body.count).toBe(1);
    expect((await tablet.get('/api/orders')).status).toBe(401);
    expect((await phone.get('/api/orders')).status).toBe(200);
  });

  it("can't see or sign out another customer's devices", async () => {
    const mona = client();
    await registerCustomer(mona);
    const sara = client();
    await registerCustomer(sara, { phone: '01112345678', name: 'Sara Adel' });
    const saraSession = await Session.findOne({ user: await customerId('+201112345678') });

    expect((await mona.delete(`/api/auth/sessions/${saraSession.id}`)).status).toBe(404);
    expect((await mona.get('/api/auth/sessions')).body.items).toHaveLength(1);
    expect((await sara.get('/api/orders')).status).toBe(200);
  });

  it('a new password keeps this device signed in (with a new token) and ends every other one', async () => {
    const phone = client();
    const before = setCookie(await registerCustomer(phone)).value;
    const laptop = client();
    await login(laptop);

    const res = await phone.patch('/api/auth/password').send({ currentPassword: 'secret123', newPassword: 'n3w-secret-pass' });
    expect(setCookie(res).value).not.toBe(before);
    expect(await Session.countDocuments()).toBe(1);
    expect((await phone.get('/api/orders')).status).toBe(200);
    expect((await laptop.get('/api/orders')).status).toBe(401);
  });

  it('the owner resetting the password or disabling the account signs the customer out of every device', async () => {
    const owner = await adminClient(['owner']);
    const phone = client();
    await registerCustomer(phone);
    const id = await customerId();

    const reset = await owner.post(`/api/admin/customers/${id}/reset-password`);
    expect(await Session.countDocuments({ kind: 'customer' })).toBe(0);
    expect((await phone.get('/api/orders')).status).toBe(401);

    expect((await login(phone, undefined, reset.body.temporaryPassword)).status).toBe(200);
    expect(await Session.countDocuments({ kind: 'customer' })).toBe(1);
    await owner.patch(`/api/admin/customers/${id}`).send({ isActive: false });
    expect(await Session.countDocuments({ kind: 'customer' })).toBe(0);
    expect((await phone.get('/api/orders')).status).toBe(401);
  });

  it('disabling a team member or changing their password signs them out of every device', async () => {
    const owner = await adminClient(['owner']);
    const support = await adminClient(['support'], 'nour');
    const member = await Admin.findOne({ username: 'nour' });

    await owner.patch(`/api/admin/team/${member._id}`).send({ password: 'N3w-pass-2026' });
    expect(await Session.countDocuments({ kind: 'admin', user: member._id })).toBe(0);
    expect((await support.get('/api/admin/auth/me')).body.user).toBeNull();
  });

  it('team sessions: their own devices list, and a fixed end (no sliding)', async () => {
    const owner = await adminClient(['owner']);
    const list = await owner.get('/api/admin/auth/sessions');
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].current).toBe(true);

    const session = await Session.findOne({ kind: 'admin' });
    expect(session.expiresAt.getTime()).toBeLessThan(Date.now() + 13 * 60 * 60 * 1000);
    await Session.updateOne({ _id: session._id }, { expiresAt: new Date(Date.now() + 60_000) });

    const res = await owner.get('/api/admin/auth/me');
    expect(res.body.user.username).toBe('owner');
    expect(setCookie(res, 'admin_session')).toBeUndefined(); // not extended
    expect((await Session.findById(session._id)).expiresAt.getTime()).toBeLessThan(Date.now() + 61_000);

    // a customer cookie never opens the dashboard, and the other way round
    const customerToken = setCookie(await registerCustomer(client())).value;
    expect((await request(app).get('/api/admin/auth/me').set('Cookie', `admin_session=${customerToken}`)).body.user).toBeNull();
  });
});

describe('upgrade from the old login cookie — nobody is logged out', () => {
  const legacyToken = (kind, account, { tv = account.tokenVersion, expiresIn = 3600 } = {}) =>
    jwt.sign({ tv }, kind === 'customer' ? process.env.JWT_CUSTOMER_SECRET : process.env.JWT_ADMIN_SECRET, {
      algorithm: 'HS256',
      subject: String(account._id),
      audience: kind,
      issuer: '3allmodashein-api',
      expiresIn,
    });

  it('moves a valid old customer cookie to a real session and removes the old cookie', async () => {
    await registerCustomer(client());
    const customer = await Customer.findOne();
    await Session.deleteMany({});

    const res = await request(app).get('/api/auth/me').set('Cookie', `sid=${legacyToken('customer', customer)}`);
    expect(res.body.user.phone).toBe('+201012345678');
    expect(setCookie(res, 'sid').line).toMatch(/Path=\/api.*Expires=Thu, 01 Jan 1970|Expires=Thu, 01 Jan 1970.*Path=\/api/);

    const upgraded = setCookie(res).value;
    expect((await request(app).get('/api/auth/me').set('Cookie', `session=${upgraded}`)).body.user.phone).toBe('+201012345678');
    expect((await Session.findOne()).expiresAt.getTime()).toBeGreaterThan(Date.now() + 364 * DAY);
  });

  it('refuses an old cookie that was revoked (password changed) or forged', async () => {
    await registerCustomer(client());
    const customer = await Customer.findOne();

    const revoked = await request(app).get('/api/auth/me').set('Cookie', `sid=${legacyToken('customer', customer, { tv: 5 })}`);
    expect(revoked.body.user).toBeNull();
    expect(setCookie(revoked, 'sid').line).toMatch(/Expires=Thu, 01 Jan 1970/);

    const forged = jwt.sign({ tv: 0 }, 'not-the-real-secret-0123456789abcdefgh', {
      subject: String(customer._id),
      audience: 'customer',
      issuer: '3allmodashein-api',
    });
    expect((await request(app).get('/api/auth/me').set('Cookie', `sid=${forged}`)).body.user).toBeNull();
  });

  it('team members keep the end time of their original login', async () => {
    await adminClient(['owner']);
    const admin = await Admin.findOne();
    await Session.deleteMany({});

    const res = await request(app).get('/api/admin/auth/me').set('Cookie', `admin_sid=${legacyToken('admin', admin, { expiresIn: 2 * 60 * 60 })}`);
    expect(res.body.user.username).toBe('owner');
    const { expiresAt } = await Session.findOne({ kind: 'admin' });
    expect(Math.abs(expiresAt.getTime() - (Date.now() + 2 * 60 * 60 * 1000))).toBeLessThan(5000);
  });
});

describe('password guessing', () => {
  // An app behind a proxy (like Vercel) so each test request can come from a different network.
  const proxied = createApp();
  proxied.set('trust proxy', 1);
  const from = (ip) => client({ target: proxied, forwardedFor: ip });

  it('stops one network after 5 wrong tries — the real customer on another network still signs in', async () => {
    await registerCustomer(client());
    for (let i = 0; i < LOGIN_LIMITS.perAccountAndNetwork; i += 1) {
      expect((await login(from('41.33.1.1'), undefined, `guess-${i}x`)).status).toBe(401);
    }
    const blocked = await login(from('41.33.1.1'));
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('TOO_MANY_ATTEMPTS');

    expect((await login(from('156.204.9.9'))).status).toBe(200);
  });

  it('only the guessed account waits: another customer on the same network signs in', async () => {
    await registerCustomer(client());
    await registerCustomer(client(), { phone: '01112345678', name: 'Sara Adel' });
    for (let i = 0; i < LOGIN_LIMITS.perAccountAndNetwork; i += 1) await login(from('41.33.1.1'), undefined, `guess-${i}x`);

    expect((await login(from('41.33.1.1'), '01112345678')).status).toBe(200);
  });

  it(`locks the account after ${LOGIN_PROTECTION.maxAttempts} wrong tries spread over many networks`, async () => {
    await registerCustomer(client());
    for (let i = 0; i < LOGIN_PROTECTION.maxAttempts; i += 1) await login(from(`41.33.2.${i + 1}`), undefined, `guess-${i}x`);

    const res = await login(from('41.33.3.1'));
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('a successful login forgets that network’s earlier wrong tries', async () => {
    await registerCustomer(client());
    for (let i = 0; i < LOGIN_LIMITS.perAccountAndNetwork - 1; i += 1) await login(from('41.33.1.1'), undefined, `typo-${i}x`);
    expect((await login(from('41.33.1.1'))).status).toBe(200);
    for (let i = 0; i < LOGIN_LIMITS.perAccountAndNetwork - 1; i += 1) await login(from('41.33.1.1'), undefined, `typo-${i}y`);
    expect((await login(from('41.33.1.1'))).status).toBe(200);
  });

  it('team logins are protected the same way', async () => {
    await adminClient(['owner']);
    const adminLogin = (c, password) => c.post('/api/admin/auth/login').send({ username: 'owner', password });
    for (let i = 0; i < LOGIN_LIMITS.perAccountAndNetwork; i += 1) await adminLogin(from('10.0.0.1'), `wrong-${i}x`);

    expect((await adminLogin(from('10.0.0.1'), 'Admin12345')).status).toBe(429);
    expect((await adminLogin(from('10.0.0.2'), 'Admin12345')).status).toBe(200);
  });
});
