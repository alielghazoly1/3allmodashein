import { afterEach, describe, expect, it, vi } from 'vitest';
import { Secret, TOTP } from 'otpauth';
import { RESET_PHRASE } from '@3allmoda/shared';
import { Activity } from '../src/models/Activity.js';
import { Admin } from '../src/models/Admin.js';
import { AdminAuthenticator } from '../src/models/AdminAuthenticator.js';
import { Batch } from '../src/models/Batch.js';
import { Customer } from '../src/models/Customer.js';
import { Order } from '../src/models/Order.js';
import { Session } from '../src/models/Session.js';
import { Settings } from '../src/models/Settings.js';
import { deleteFiles } from '../src/services/storage.js';
import { adminClient, client, createOrder, orderInGsh, registerCustomer, uploadOrderFile } from './helpers.js';

const RESET = '/api/admin/data-reset';
const codeOf = (secret, at = Date.now()) => new TOTP({ secret: Secret.fromBase32(secret) }).generate({ timestamp: at });

afterEach(() => vi.useRealTimers());

/** The app's next code: a code works once, so each step of a test moves 30 s on. */
const nextCode = (secret) => {
  const at = Date.now() + 30_000;
  vi.useFakeTimers({ toFake: ['Date'], now: at });
  return codeOf(secret, at);
};

async function linked(owner) {
  const { secret } = (await owner.post(`${RESET}/authenticator`).send({ password: 'Admin12345' })).body;
  expect((await owner.post(`${RESET}/authenticator/confirm`).send({ code: codeOf(secret) })).body.linked).toBe(true);
  return secret;
}

async function testData(owner) {
  const customer = client();
  await registerCustomer(customer);
  const image = (await uploadOrderFile(customer, 'image')).body.upload.id;
  const { order } = (await createOrder(customer, { images: [image] })).body;
  await owner.post(`/api/admin/orders/${order.id}/verify-payment`).send({ receivedAmount: 700 });
  await orderInGsh(owner, [order.id]);
  return { customer, order };
}

describe('wiping the test data', () => {
  it('only the owner, only with the authenticator linked behind the password', async () => {
    for (const role of ['accountant', 'splitter', 'warehouse', 'editor', 'support']) {
      const member = await adminClient([role], `m-${role}`);
      expect((await member.get(RESET)).status).toBe(403);
      expect((await member.post(RESET).send({ code: '123456', phrase: RESET_PHRASE })).status).toBe(403);
    }
    expect((await client().post(RESET).send({ code: '123456', phrase: RESET_PHRASE })).status).toBe(401);

    const owner = await adminClient(['owner'], 'boss');
    expect((await owner.post(RESET).send({ code: '123456', phrase: RESET_PHRASE })).body.code).toBe('NOT_LINKED');
    expect((await owner.post(`${RESET}/authenticator`).send({ password: 'wrong' })).status).toBe(422);

    const { secret, uri } = (await owner.post(`${RESET}/authenticator`).send({ password: 'Admin12345' })).body;
    expect(uri).toMatch(/^otpauth:\/\/totp\/3allmoda:boss\?/);
    // started but not confirmed: opens nothing
    expect((await owner.post(RESET).send({ code: codeOf(secret), phrase: RESET_PHRASE })).body.code).toBe('NOT_LINKED');
    expect((await owner.post(`${RESET}/authenticator/confirm`).send({ code: codeOf(secret) })).status).toBe(200);
    // the secret is never kept as it is, and never replaced without a code
    expect(JSON.stringify(await AdminAuthenticator.find().lean())).not.toContain(secret);
    expect((await owner.post(`${RESET}/authenticator`).send({ password: 'Admin12345' })).body.code).toBe('ALREADY_LINKED');
    expect((await owner.get(RESET)).body).toEqual({ linked: true, counts: { orders: 0, customers: 0, batches: 0, tickets: 0 } });
  });

  it('a wrong, old or used code, or another sentence, wipes nothing', async () => {
    const owner = await adminClient(['owner'], 'boss');
    const secret = await linked(owner);
    await testData(owner);
    const wipe = (code, phrase = RESET_PHRASE) => owner.post(RESET).send({ code, phrase });
    expect((await wipe(codeOf(secret, Date.now() - 5 * 60_000))).status).toBe(422);
    expect((await wipe('12345')).status).toBe(422);
    const code = nextCode(secret);
    expect((await wipe(code, 'امسح')).status).toBe(422);
    expect((await owner.post(`${RESET}/authenticator/unlink`).send({ code })).body.linked).toBe(false); // the code was right…
    expect((await wipe(code)).body.code).toBe('NOT_LINKED'); // …and is used now
    expect(await Order.countDocuments()).toBe(1);
    expect(await Customer.countDocuments()).toBe(1);
  });

  it('wipes the orders, customers, GSH and their files — and keeps the team, its sessions and the settings', async () => {
    const owner = await adminClient(['owner'], 'boss');
    const secret = await linked(owner);
    await owner.put('/api/admin/orders/deposit-plans').send({ plans: [{ percent: 50, rate: 14 }] });
    const { customer, order } = await testData(owner);
    const files = [];
    for (const doc of await Order.find().lean()) files.push(doc.receipt.publicId, ...doc.request.attachments.map((item) => item.publicId));
    const team = await Admin.countDocuments();

    const code = nextCode(secret);
    const both = await Promise.all([owner.post(RESET).send({ code, phrase: RESET_PHRASE }), owner.post(RESET).send({ code, phrase: RESET_PHRASE })]);
    expect(both.map((res) => res.status).sort()).toEqual([200, 422]); // one code, once
    expect(both.find((res) => res.status === 200).body.deleted).toMatchObject({ orders: 1, customers: 1, batches: 1, files: 2, filesFailed: 0 });
    expect([...vi.mocked(deleteFiles).mock.calls[0][0]].sort()).toEqual(files.sort());

    expect(await Promise.all([Order, Customer, Batch].map((Model) => Model.countDocuments()))).toEqual([0, 0, 0]);
    expect(await Session.countDocuments({ kind: 'customer' })).toBe(0);
    expect((await customer.get(`/api/orders/${order.id}`)).status).toBe(401);
    expect(await Admin.countDocuments()).toBe(team);
    expect((await Settings.findOne().lean()).depositPlans).toHaveLength(1);
    expect((await owner.get(RESET)).body.linked).toBe(true); // still signed in, still linked
    expect((await Activity.find().lean()).map((entry) => entry.action)).toEqual(['settings.data_reset']);

    // unlinked with a code only
    expect((await owner.post(`${RESET}/authenticator/unlink`).send({ code })).status).toBe(422);
    expect((await owner.post(`${RESET}/authenticator/unlink`).send({ code: nextCode(secret) })).body.linked).toBe(false);
  });
});
