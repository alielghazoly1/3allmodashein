import { describe, expect, it } from 'vitest';
import { Order } from '../src/models/Order.js';
import { deleteImages, uploadImages } from '../src/services/storage.js';
import { PNG, SHEIN_LINK, adminClient, client, createOrder, createOrderFromOlderPage, gshToSaudi, orderInGsh, registerCustomer, uploadOrderFile } from './helpers.js';

const NEW_BAG = 'https://onelink.shein.com/14/new-bag';

async function setup() {
  const customer = client();
  await registerCustomer(customer);
  const images = [(await uploadOrderFile(customer, 'image')).body.upload.id, (await uploadOrderFile(customer, 'image')).body.upload.id];
  const { order } = (await createOrder(customer, { details: `${SHEIN_LINK}\nالفستان مقاس M`, images })).body;
  const editor = await adminClient(['editor'], 'salma', 'Salma Editor');
  const owner = await adminClient(['owner'], 'boss');
  const url = `/api/admin/orders/${order.id}`;
  const load = async () => (await editor.get(url)).body.order;
  return { customer, order, editor, owner, url, load };
}

/** The edit as the dashboard sends it: multipart. */
function edit(member, url, { details, keep, reason, rev, photos = 0, body = {} }) {
  const req = member.put(`${url}/request`).field('keep', JSON.stringify(keep)).field('rev', String(rev));
  if (details !== undefined) req.field('details', details);
  if (reason) req.field('reason', reason);
  for (const [key, value] of Object.entries(body)) req.field(key, value);
  for (let i = 0; i < photos; i += 1) req.attach('images', PNG, { filename: `new-${i}.png`, contentType: 'image/png' });
  return req;
}

describe('the team edits what a customer asked for', () => {
  it('links, words and photos — shown as what changed only, the customer sees the result and that the team edited it', async () => {
    const { customer, order, editor, url, load } = await setup();
    const before = await load();
    expect(before).toMatchObject({ requestRev: 0, edits: [] });
    const [first, second] = before.request.images;
    expect(first.id).not.toBe(second.id);
    expect((await customer.get(`/api/orders/${order.id}`)).body.order.teamEditedAt).toBeNull();

    const res = await edit(editor, url, { details: `${NEW_BAG}\r\nالفستان مقاس M`, keep: [second.id], reason: 'الأولاني خلص', rev: 0, photos: 1 });
    expect(res.status).toBe(200);
    const saved = res.body.order;
    expect(saved).toMatchObject({ links: [NEW_BAG], requestRev: 1, request: { text: `${NEW_BAG}\nالفستان مقاس M` } });
    expect(saved.request.images).toHaveLength(2);
    expect(saved.request.images[0].id).toBe(second.id);
    expect(saved.edits).toEqual([
      expect.objectContaining({
        by: 'Salma Editor',
        reason: 'الأولاني خلص',
        links: { removed: [SHEIN_LINK], added: [NEW_BAG] },
        text: null, // the words are the same: not shown as changed
        images: { removed: [expect.objectContaining({ id: first.id })], added: [expect.objectContaining({ id: saved.request.images[1].id })] },
        reverted: null,
        canRevert: true,
      }),
    ]);
    expect(res.body.activity[0]).toMatchObject({
      action: 'order.edited',
      actor: { name: 'Salma Editor' },
      details: { linksAdded: 1, linksRemoved: 1, text: false, photosAdded: 1, photosRemoved: 1, reason: 'الأولاني خلص' },
    });
    expect(deleteImages).not.toHaveBeenCalled(); // kept for the history and the undo

    const mine = (await customer.get(`/api/orders/${order.id}`)).body.order;
    expect(mine).toMatchObject({ links: [NEW_BAG], teamEditedAt: expect.any(String) });
    expect(JSON.stringify(mine)).not.toMatch(/Salma|خلص/); // not who, not why
    expect(mine.edits).toBeUndefined();

    // nothing changed → nothing recorded
    const same = await edit(editor, url, { details: saved.request.text, keep: saved.request.images.map((image) => image.id), rev: 1 });
    expect(same.body.order).toMatchObject({ requestRev: 1 });
    expect(same.body.order.edits).toHaveLength(1);
  });

  it('only who was given it — and only valid requests', async () => {
    const { customer, editor, url, load } = await setup();
    const { request } = await load();
    const keep = request.images.map((image) => image.id);
    for (const roles of [['accountant'], ['splitter'], ['purchasing'], ['warehouse'], ['support'], ['shipping']]) {
      const member = await adminClient(roles, `m-${roles[0]}`);
      expect((await edit(member, url, { details: NEW_BAG, keep, rev: 0 })).status).toBe(403);
    }
    expect((await edit(customer, url, { details: NEW_BAG, keep, rev: 0 })).status).toBe(401);
    // given on top of another job
    const both = await adminClient(['purchasing', 'editor'], 'both');
    expect((await edit(both, url, { details: NEW_BAG, keep, rev: 0 })).status).toBe(200);

    expect((await edit(editor, url, { details: 'من غير لينك', keep: [], rev: 1 })).body.errors[0].field).toBe('details');
    expect((await edit(editor, url, { details: NEW_BAG, keep: ['not-of-this-order'], rev: 1 })).status).toBe(409);
    expect((await edit(editor, url, { details: NEW_BAG, keep: ['../x'], rev: 1 })).status).toBe(422);
    expect((await edit(editor, url, { details: NEW_BAG, keep, rev: 1, body: { status: 'delivered' } })).status).toBe(422);
    expect((await editor.put(`${url}/request`).field('details', NEW_BAG).field('rev', '1')).status).toBe(422); // `keep` is never assumed
    const script = await editor.put(`${url}/request`).field('details', NEW_BAG).field('keep', '[]').field('rev', '1').attach('images', Buffer.from('<script>'), { filename: 'x.png', contentType: 'image/png' });
    expect(script.body.code).toBe('UNSUPPORTED_FILE');
    expect(uploadImages).not.toHaveBeenCalled();
    expect((await load()).requestRev).toBe(1);
  });

  it('never overwrites a change nobody saw: the customer, another member, or both at once', async () => {
    const { customer, order, editor, owner, url, load } = await setup();
    const keep = (await load()).request.images.map((image) => image.id);

    // the customer changed it while the form was open — and the other way round
    expect((await customer.patch(`/api/orders/${order.id}/request`).send({ details: `${SHEIN_LINK} أحمر`, rev: 0 })).status).toBe(200);
    expect((await edit(editor, url, { details: NEW_BAG, keep, rev: 0 })).body.code).toBe('REQUEST_CHANGED');
    expect((await edit(editor, url, { details: NEW_BAG, keep, rev: 1 })).status).toBe(200);
    expect((await customer.patch(`/api/orders/${order.id}/request`).send({ details: SHEIN_LINK, rev: 1 })).body.code).toBe('REQUEST_CHANGED');
    expect((await load()).links).toEqual([NEW_BAG]);

    // two members at the same moment: one saves, the other's uploaded photo is cleaned
    const both = await Promise.all([
      edit(editor, url, { details: `${NEW_BAG} 1`, keep, rev: 2, photos: 1 }),
      edit(owner, url, { details: `${NEW_BAG} 2`, keep, rev: 2, photos: 1 }),
    ]);
    expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
    const saved = await Order.findById(order.id).lean();
    expect(saved.requestRev).toBe(3);
    expect(saved.edits).toHaveLength(2);
    expect(saved.request.attachments).toHaveLength(3);
    expect(deleteImages).toHaveBeenCalledTimes(uploadImages.mock.calls.length - 1);
  });

  it('undoes the latest edit, then the one before — never one the customer changed after', async () => {
    const { customer, order, editor, url, load } = await setup();
    const original = await load();
    const ids = original.request.images.map((image) => image.id);
    await edit(editor, url, { details: NEW_BAG, keep: [ids[0]], rev: 0 });
    const two = (await edit(editor, url, { details: `${NEW_BAG} مقاس L`, keep: [], rev: 1 })).body.order;
    const [second, first] = two.edits;
    expect([second.canRevert, first.canRevert]).toEqual([true, false]);

    const revert = (id) => editor.post(`${url}/request/edits/${id}/revert`).send({});
    expect((await revert(first.id)).body.code).toBe('EDIT_NOT_LATEST');
    const one = (await revert(second.id)).body.order;
    expect(one.request.images.map((image) => image.id)).toEqual([ids[0]]);
    expect(one.edits.map((entry) => [entry.canRevert, entry.reverted?.by ?? null])).toEqual([[false, 'Salma Editor'], [true, null]]);
    const back = (await revert(first.id)).body.order;
    expect(back).toMatchObject({ links: original.links, request: original.request, requestRev: 4 });
    expect((await revert(first.id)).status).toBe(409);
    expect((await customer.get(`/api/orders/${order.id}`)).body.order.teamEditedAt).toBeNull();

    // the customer changes it after an edit: theirs stays
    const again = (await edit(editor, url, { details: NEW_BAG, keep: ids, rev: 4 })).body.order;
    expect((await customer.patch(`/api/orders/${order.id}/request`).send({ details: SHEIN_LINK, rev: 5 })).status).toBe(200);
    expect((await revert(again.edits[0].id)).body.code).toBe('EDIT_NOT_LATEST');
    expect((await customer.get(`/api/orders/${order.id}`)).body.order.teamEditedAt).toBeNull(); // theirs is the last word
  });

  it('works on orders of before the free text box, and puts them back as they were', async () => {
    const customer = client();
    await registerCustomer(customer);
    const { order } = (await createOrderFromOlderPage(customer, { links: [SHEIN_LINK], note: 'مقاس M' })).body;
    await Order.collection.updateOne({ code: order.code }, { $unset: { requestRev: 1, edits: 1 } });
    const editor = await adminClient(['editor']);
    const url = `/api/admin/orders/${order.id}`;
    const edited = (await edit(editor, url, { details: `${NEW_BAG}\nمقاس M`, keep: [], rev: 0 })).body.order;
    expect(edited).toMatchObject({ links: [NEW_BAG], note: '', request: { text: `${NEW_BAG}\nمقاس M` } });
    expect(edited.edits[0]).toMatchObject({ text: null, links: { removed: [SHEIN_LINK], added: [NEW_BAG] } });
    const back = (await editor.post(`${url}/request/edits/${edited.edits[0].id}/revert`).send({})).body.order;
    expect(back).toMatchObject({ links: [SHEIN_LINK], note: 'مقاس M', request: null });
  });

  it('until the order is sorted; keeps the last 15 edits and deletes only the photos nothing shows any more', async () => {
    const { order, editor, owner, url, load } = await setup();
    await owner.post(`${url}/verify-payment`).send({ receivedAmount: 1000 });
    const { batch } = (await orderInGsh(owner, [order.id])).body;
    await gshToSaudi(owner, batch.id);
    await owner.post(`/api/admin/batches/${batch.id}/arrive`).send({});
    const ids = (await load()).request.images.map((image) => image.id);

    await edit(editor, url, { details: NEW_BAG, keep: [ids[1]], rev: 0 }); // takes photo 0 out
    for (let rev = 1; rev <= 14; rev += 1) await edit(editor, url, { details: `${NEW_BAG} ${rev}`, keep: [ids[1]], rev });
    expect(deleteImages).not.toHaveBeenCalled();
    await edit(editor, url, { details: `${NEW_BAG} 15`, keep: [ids[1]], rev: 15 }); // the 16th: the first one goes
    expect((await load()).edits).toHaveLength(15);
    expect(deleteImages).toHaveBeenCalledTimes(1);
    expect(deleteImages.mock.calls[0][0]).toEqual([expect.stringContaining(ids[0])]);

    await owner.post(`${url}/sort`);
    expect((await edit(editor, url, { details: SHEIN_LINK, keep: [ids[1]], rev: 16 })).body.code).toBe('ORDER_LOCKED');
    const sorted = await load();
    expect(sorted.edits.every((entry) => !entry.canRevert)).toBe(true);
  });
});
