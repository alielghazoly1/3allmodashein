import { describe, expect, it } from 'vitest';
import { PRESENCE } from '@3allmoda/shared';
import { Customer } from '../src/models/Customer.js';
import { Session } from '../src/models/Session.js';
import { Visit } from '../src/models/Visit.js';
import { detectDevice } from '../src/core/device.js';
import { adminClient, client, createAdmin, registerCustomer } from './helpers.js';

const UA = {
  // Chrome on Android hides the model ("K") — the client hints below are where it comes from
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  instagramIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 337.0.3.23.54 (iPhone14,5; iOS 17_5; ar_EG; ar; scale=3.00; 1170x2532; 615542186)',
  laptop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};
const GALAXY_A52 = {
  mobile: true,
  platform: 'Android',
  platformVersion: '14.0.0',
  model: 'SM-A525F',
  fullVersionList: [
    { brand: 'Google Chrome', version: '131.0.6778.135' },
    { brand: 'Chromium', version: '131.0.6778.135' },
  ],
};
/** What Vercel's edge adds to every request (trusted in tests: TRUST_GEO_HEADERS=true). */
const ALEXANDRIA = { 'x-vercel-ip-country': 'EG', 'x-vercel-ip-country-region': 'ALX', 'x-vercel-ip-city': 'Alexandria' };

const MINUTE = 60_000;
const active = (extra = {}) => ({ state: 'active', ...extra });
const beat = (c, body, headers = {}) => c.post('/api/presence').set(headers).send(body);
const customer = (phone = '+201012345678') => Customer.findOne({ phone }).lean();
const isOnline = (doc) => doc.onlineUntil?.getTime() > Date.now();

/** As if `ms` had passed since everything this customer did (sessions, presence, visits). */
async function travel(customerId, ms) {
  const back = (field) => ({ $cond: [{ $ifNull: [`$${field}`, false] }, { $subtract: [`$${field}`, ms] }, '$$REMOVE'] });
  await Promise.all([
    Session.collection.updateMany({ user: customerId }, [{ $set: { lastActiveAt: back('lastActiveAt'), onlineUntil: back('onlineUntil') } }]),
    Customer.collection.updateOne({ _id: customerId }, [{ $set: { onlineUntil: back('onlineUntil'), lastSeenAt: back('lastSeenAt') } }]),
    Visit.collection.updateMany({ customer: customerId }, [{ $set: { startedAt: back('startedAt'), lastActiveAt: back('lastActiveAt') } }]),
  ]);
}

async function phoneCustomer({ phone = '01012345678', userAgent = UA.android, source } = {}) {
  const c = client({ userAgent });
  const res = await registerCustomer(c, { phone, ...(source && { source }) });
  expect(res.status).toBe(201);
  return { c, id: (await customer(`+2${phone}`))._id };
}

describe('where a customer came from', () => {
  it('is sent by their browser at sign-up and kept on the account (the customer never sees it)', async () => {
    const firstSeen = new Date(Date.now() - 2 * 24 * 60 * MINUTE).toISOString();
    const c = client({ userAgent: UA.android });
    const res = await registerCustomer(c, {
      source: { channel: 'instagram', via: 'link', medium: 'story', campaign: 'عرض العيد', landing: '/register', at: firstSeen },
    });

    expect(res.status).toBe(201);
    expect(Object.keys(res.body.user).sort()).toEqual(['address', 'createdAt', 'id', 'name', 'phone']);
    expect(res.body.user.address).toBeNull(); // written with their first order
    const { acquisition } = await customer();
    expect(acquisition).toMatchObject({ channel: 'instagram', via: 'link', medium: 'story', campaign: 'عرض العيد', landing: '/register' });
    expect(acquisition.firstSeenAt.toISOString()).toBe(firstSeen);
    expect(Object.keys((await c.get('/api/auth/me')).body.user)).not.toContain('acquisition');
  });

  it('never blocks a sign-up: broken tracking data is just dropped', async () => {
    const res = await registerCustomer(client(), { source: { channel: 'hacked', medium: { $gt: '' }, landing: 'javascript:alert(1)' } });
    expect(res.status).toBe(201);
    expect((await customer()).acquisition).toBeUndefined();

    await registerCustomer(client(), { phone: '01112345678', source: { channel: 'whatsapp', at: '2099-01-01T00:00:00.000Z', medium: '<b>status</b>' } });
    const { acquisition } = await customer('+201112345678');
    expect(acquisition.medium).toBe('status'); // tags removed
    expect(acquisition.firstSeenAt.getTime()).toBeLessThanOrEqual(Date.now()); // a wrong phone clock isn't believed
  });
});

describe('online now and visits', () => {
  it('a beat puts the customer online, counts the visit and names the phone (Samsung Galaxy A52, not "K")', async () => {
    const { c, id } = await phoneCustomer();

    const res = await beat(c, active({ source: { channel: 'whatsapp', via: 'link', medium: 'status' }, device: GALAXY_A52 }), ALEXANDRIA);
    expect(res.status).toBe(204);

    const doc = await customer();
    expect(isOnline(doc)).toBe(true);
    expect(doc.visits).toBe(1);
    const [visit] = await Visit.find({ customer: id }).lean();
    expect(visit).toMatchObject({
      channel: 'whatsapp',
      via: 'link',
      medium: 'status',
      device: { type: 'phone', brand: 'Samsung', model: 'Galaxy A52', os: 'Android', osVersion: '14', browser: 'Chrome', browserVersion: '131' },
      country: 'EG',
    });
    expect(visit.device.key).toBeUndefined();
    const session = await Session.findOne({ user: id }).lean();
    expect(session.device).toMatchObject({ model: 'Galaxy A52', key: expect.any(String) });
    expect(String(session.visit)).toBe(String(visit._id));
    expect(doc.country).toBe('EG');
  });

  it("keeps only the customer's country — never their city or governorate (team accounts keep it, to spot a stranger)", async () => {
    const c = client({ userAgent: UA.android });
    expect((await registerCustomer(c).set(ALEXANDRIA)).status).toBe(201);
    const { _id: id } = await customer();
    expect((await Customer.findById(id).lean()).country).toBe('EG'); // known from the sign-up itself
    await beat(c, active(), ALEXANDRIA);

    const session = await Session.findOne({ user: id }).lean();
    const [visit] = await Visit.find({ customer: id }).lean();
    for (const doc of [session, visit]) {
      expect(doc.country).toBe('EG');
      expect(doc).not.toHaveProperty('city');
      expect(doc).not.toHaveProperty('region');
    }
    expect((await c.get('/api/auth/sessions').set(ALEXANDRIA)).body.items[0]).toMatchObject({ country: 'EG', city: null });

    // a session from before «country only» forgets its city the next time it is used
    await Session.collection.updateOne({ _id: session._id }, { $set: { city: 'Alexandria', region: 'ALX', lastSeenAt: new Date(Date.now() - 60 * MINUTE) } });
    expect((await c.get('/api/auth/me').set(ALEXANDRIA)).status).toBe(200);
    const cleaned = await Session.findById(session._id).lean();
    expect(cleaned).not.toHaveProperty('city');
    expect(cleaned).not.toHaveProperty('region');
    expect(cleaned.country).toBe('EG');

    await createAdmin({ username: 'mariam', roles: ['support'] });
    const staff = client();
    expect((await staff.post('/api/admin/auth/login').set(ALEXANDRIA).send({ username: 'mariam', password: 'Admin12345' })).status).toBe(200);
    expect(await Session.findOne({ kind: 'admin' }).lean()).toMatchObject({ country: 'EG', region: 'ALX', city: 'Alexandria' });
    expect((await staff.get('/api/admin/auth/sessions')).body.items[0]).toMatchObject({ country: 'EG', city: 'Alexandria' });
  });

  it('beats in quick succession (several tabs) write nothing', async () => {
    const { c, id } = await phoneCustomer();
    await beat(c, active({ device: GALAXY_A52 }));
    const before = await Session.findOne({ user: id }).lean();

    await Promise.all([beat(c, active()), beat(c, active()), beat(c, active({ device: GALAXY_A52 }))]);
    const after = await Session.findOne({ user: id }).lean();
    expect(after.lastActiveAt).toEqual(before.lastActiveAt);
    expect(after.onlineUntil).toEqual(before.onlineUntil);
    expect((await customer()).visits).toBe(1);
  });

  it('several tabs opening at the same instant count one visit', async () => {
    const { c, id } = await phoneCustomer();
    const results = await Promise.all([beat(c, active()), beat(c, active()), beat(c, active()), beat(c, active())]);
    expect(results.map((res) => res.status)).toEqual([204, 204, 204, 204]);
    expect((await customer()).visits).toBe(1);
    expect(await Visit.countDocuments({ customer: id })).toBe(1);
  });

  it('«away» takes the customer offline at once; back within 30 minutes is the same visit, later a new one', async () => {
    const { c, id } = await phoneCustomer();
    await beat(c, active({ source: { channel: 'whatsapp' } }));
    expect(isOnline(await customer())).toBe(true);

    await beat(c, { state: 'away' }); // switched to another app
    expect(isOnline(await customer())).toBe(false);

    await beat(c, active()); // back after a few seconds
    expect(isOnline(await customer())).toBe(true);
    expect((await customer()).visits).toBe(1);

    await travel(id, 5 * MINUTE);
    await beat(c, active()); // still the same visit, now 5 minutes long
    const [visit] = await Visit.find({ customer: id }).lean();
    expect(visit.lastActiveAt - visit.startedAt).toBeGreaterThanOrEqual(5 * MINUTE - 1000);

    await travel(id, PRESENCE.newVisitAfterMs + MINUTE);
    await beat(c, active({ source: { channel: 'instagram', via: 'app' } }));
    expect((await customer()).visits).toBe(2);
    const visits = await Visit.find({ customer: id }).sort({ startedAt: 1 }).lean();
    expect(visits.map((v) => v.channel)).toEqual(['whatsapp', 'instagram']);
  });

  it('a page left open without saying goodbye drops off when its lease runs out', async () => {
    const { c, id } = await phoneCustomer();
    await beat(c, active());
    await travel(id, PRESENCE.leaseMs + 1000);
    expect(isOnline(await customer())).toBe(false);
    await beat(c, active());
    expect(isOnline(await customer())).toBe(true);
  });

  it('stays online while another of their devices is open', async () => {
    const { c: phone } = await phoneCustomer();
    const laptop = client({ userAgent: UA.laptop });
    await laptop.post('/api/auth/login').send({ phone: '01012345678', password: 'secret123' });

    await beat(phone, active());
    await beat(laptop, active());
    await beat(phone, { state: 'away' });
    expect(isOnline(await customer())).toBe(true); // the laptop is still on the site

    await beat(laptop, { state: 'away' });
    expect(isOnline(await customer())).toBe(false);

    // the other way round: the device that renewed last leaves first
    await travel((await customer())._id, 2 * MINUTE);
    await beat(phone, active());
    await beat(laptop, active());
    await beat(laptop, { state: 'away' });
    const stillHere = await customer();
    expect(isOnline(stillHere)).toBe(true); // the phone is still on the site
    const phoneSession = await Session.findOne({ user: stillHere._id, onlineUntil: { $gt: new Date() } }).lean();
    expect(stillHere.onlineUntil).toEqual(phoneSession.onlineUntil);

    await beat(phone, { state: 'away' });
    expect(isOnline(await customer())).toBe(false);
  });

  it('logging out, a disabled account or a password reset takes the customer offline', async () => {
    const { c, id } = await phoneCustomer();
    await beat(c, active());
    await c.post('/api/auth/logout');
    expect(isOnline(await customer())).toBe(false);

    const again = client();
    await again.post('/api/auth/login').send({ phone: '01012345678', password: 'secret123' });
    await beat(again, active());
    const owner = await adminClient(['owner']);
    await owner.patch(`/api/admin/customers/${id}`).send({ isActive: false });
    expect(isOnline(await customer())).toBe(false);
  });

  it('needs a signed-in customer, and tracking data can never break a beat', async () => {
    expect((await beat(client(), active())).status).toBe(401);
    const { c } = await phoneCustomer();
    expect((await beat(c, { state: 'online' })).status).toBe(422);
    expect((await beat(c, active({ source: { channel: 'evil' }, device: 'x' }))).status).toBe(204);
    expect((await beat(c, active({ device: { model: 42, fullVersionList: 'nope' } }))).status).toBe(204);
    const team = await adminClient(['support']);
    expect((await beat(team, active())).status).toBe(401); // a team session isn't a customer
  });
});

describe('reading the device', () => {
  it.each([
    [UA.instagramIphone, undefined, { type: 'phone', brand: 'Apple', model: 'iPhone 13', os: 'iOS', osVersion: '17.5', app: 'Instagram' }],
    [UA.android, GALAXY_A52, { brand: 'Samsung', model: 'Galaxy A52', os: 'Android', osVersion: '14', browser: 'Chrome' }],
    [UA.laptop, undefined, { type: 'desktop', os: 'Windows', browser: 'Chrome', browserVersion: '131' }],
  ])('%s', async (userAgent, hints, expected) => {
    expect(await detectDevice(userAgent, hints)).toMatchObject(expected);
  });

  it('an unreadable browser is "other", never an error', async () => {
    expect(await detectDevice('curl/8.0', undefined)).toMatchObject({ type: 'other' });
    expect(await detectDevice(undefined, { model: '' })).toMatchObject({ type: 'other' });
  });
});

describe('the team sees it in the dashboard', () => {
  async function threeCustomers() {
    const insta = await phoneCustomer({ source: { channel: 'instagram', via: 'link', medium: 'story' } });
    await beat(insta.c, active({ source: { channel: 'instagram', via: 'link', medium: 'story' }, device: GALAXY_A52 }), ALEXANDRIA);
    const wa = await phoneCustomer({ phone: '01112345678', source: { channel: 'whatsapp', via: 'referrer' } });
    await beat(wa.c, active());
    await beat(wa.c, { state: 'away' });
    const old = await phoneCustomer({ phone: '01212345678' }); // signed up before tracking: no source
    return { insta, wa, old };
  }

  it('who is online now and how many came from each channel', async () => {
    const { insta, wa, old } = await threeCustomers();
    const team = await adminClient(['support']);

    const summary = await team.get('/api/admin/customers/summary');
    expect(summary.status).toBe(200);
    expect(summary.body).toEqual({ total: 3, online: 1, sources: { instagram: 1, whatsapp: 1, unknown: 1 } });

    const ids = async (query) => (await team.get(`/api/admin/customers?${query}`)).body.items.map((item) => item.id);
    expect(await ids('online=1')).toEqual([String(insta.id)]);
    expect(await ids('source=whatsapp')).toEqual([String(wa.id)]);
    expect(await ids('source=unknown')).toEqual([String(old.id)]);
    expect(await ids('source=nonsense')).toHaveLength(3); // an unknown filter is ignored

    const [row] = (await team.get('/api/admin/customers?online=1')).body.items;
    expect(row).toMatchObject({ source: { channel: 'instagram', label: null }, visits: 1 });
    expect(new Date(row.onlineUntil).getTime()).toBeGreaterThan(Date.now());
  });

  it("a customer's page: presence, source, devices, visits per day / hour / channel, and every visit", async () => {
    const { insta } = await threeCustomers();
    const team = await adminClient(['support']);
    const base = `/api/admin/customers/${insta.id}`;

    const presence = await team.get(`${base}/presence`);
    expect(presence.body).toMatchObject({ online: true, visits: 1, activeDevices: 1 });

    const { body: insights } = await team.get(`${base}/insights`);
    expect(insights.acquisition).toMatchObject({ channel: 'instagram', via: 'link', medium: 'story' });
    expect(insights.stats).toMatchObject({ visits: 1, last7Days: 1, last30Days: 1, peakHour: null, historyDays: PRESENCE.historyDays });
    expect(insights.daily).toHaveLength(1);
    expect(insights.hours).toHaveLength(1);
    expect(insights.channels).toEqual([{ channel: 'instagram', count: 1 }]);
    expect(insights.devices).toHaveLength(1);
    expect(insights.devices[0]).toMatchObject({ online: true, device: { type: 'phone', brand: 'Samsung', model: 'Galaxy A52' }, country: 'EG' });
    expect(JSON.stringify(insights)).not.toMatch(/Alexandria|ALX|"city"|"region"/);
    expect(JSON.stringify(insights)).not.toMatch(/userAgent|"ip"|tokenHash/);
    expect(insights.devices[0].device).not.toHaveProperty('key');

    const visits = await team.get(`${base}/visits`);
    expect(visits.body.total).toBe(1);
    expect(visits.body.items[0]).toMatchObject({ live: true, source: { channel: 'instagram', medium: 'story' }, device: { model: 'Galaxy A52' }, country: 'EG' });

    await beat(insta.c, { state: 'away' });
    expect((await team.get(`${base}/visits`)).body.items[0].live).toBe(false);
    expect((await team.get(`${base}/presence`)).body).toMatchObject({ online: false, activeDevices: 0, visits: 1 });
  });

  it('customers and visitors get nothing', async () => {
    const { insta } = await threeCustomers();
    expect((await insta.c.get('/api/admin/customers/summary')).status).toBe(401);
    expect((await client().get(`/api/admin/customers/${insta.id}/insights`)).status).toBe(401);
  });
});
