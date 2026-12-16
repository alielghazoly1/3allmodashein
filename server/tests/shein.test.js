import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminClient } from './helpers.js';
import { SheinCache } from '../src/models/SheinCache.js';
import { ProviderKey } from '../src/models/ProviderKey.js';
import { parseSharePage } from '../src/services/shein/shareLinks.js';

/*
 * «تسعير شي إن» — SHEIN is never reached: the share pages (onelink.shein.com) and crawlora.net's answers are faked
 * below, shaped like the real ones (2026-12-14).
 */

const sharePage = (deeplink, { country = 'SA', title, image } = {}) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>قميص رجالي</title>
${title ? `<meta property="og:title" content="${title}"/>` : ''}
${image ? `<meta property="og:image" content="${image}"/>` : ''}
<meta property="og:description" content="لقد اكتشفت منتجات رائعة على موقع شي إن، تعالوا وتحققوا منها!"/>
</head>
<body>
<input id="url" value="https://api-shein.shein.com/h5/sharejump/appjump?onelink=64/abc&amp;requestId=olw-1&amp;localcountry=${country}" style="display: none"/>
<input id="deeplink" value="${deeplink}" style="display: none"/>
<input id="onelink" value="https://onelink.shein.com/64/abc?forceRed=1" style="display: none"/>
</body></html>`;

const productDeeplink = (goodsId) => `sheinlink://applink/goods?data=${encodeURIComponent(JSON.stringify({ goods_id: goodsId, shc: '2_TEST' }))}`;
const bagDeeplink = (country = 'SA') =>
  `sheinlink://applink/share_receiver?data=${encodeURIComponent(JSON.stringify({ group_id: 'gTESTGROUP', local_country: country, cart_share: '1' }))}`;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (data) => json({ code: 200, msg: 'OK', data });

const CRAWLORA_KEY = 'crawlora_test0123456789abcdef4c0d';
const crawloraCall = (goodsId) => `/api/v1/shein/products/detail?goods_id=${goodsId}&country=SA`;

/** crawlora.net's answer for a shirt (trimmed): English names, "SR" prices, sizes in any order, http colour photos. */
const PRODUCT = {
  goods_id: '568352021',
  goods_sn: 'sm260916162634892950389',
  goods_name: "Calvornis Men's Formal Casual Long Sleeve Shirt",
  category_name: 'Men Tops',
  sale_price: 'SR54.00',
  retail_price: 'SR60.00',
  images: [
    'https://img.ltwebstatic.com/v4/j/dps/PS202612082221/2eb4dee7_thumbnail_405x552.jpg',
    'https://img.ltwebstatic.com/v4/j/dps/PS202612082221/2eb4dee7_thumbnail_750x999.webp',
    'javascript:alert(1)',
  ],
  color_variants: [
    { goods_id: '543121121', color_name: 'Army Green', color_image: 'http://img.ltwebstatic.com/v4/j/pi/2026/07/30/b2/green.jpg' },
    { goods_id: '568352021', color_name: 'Black', color_image: 'http://img.ltwebstatic.com/v4/j/pi/2026/09/16/aa/black.jpg' },
    { goods_id: 'x', color_name: 'Broken' },
  ],
  sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((name, i) => ({ attr_id: 87, attr_name: 'Size', attr_value_id: 750 + i, attr_value_name: name })),
  skus: [
    { sku_code: 'I3', sku_sale_attr: 'XXL', stock: '20', sale_price: 'SR57.00', retail_price: 'SR57.00' },
    { sku_code: 'I6', sku_sale_attr: 'XS', stock: '20', sale_price: 'SR56.00', retail_price: 'SR56.00' },
    { sku_code: 'I1', sku_sale_attr: 'XL', stock: '0', sale_price: 'SR54.00', retail_price: 'SR54.00' },
    { sku_code: 'I6b', sku_sale_attr: 'L', stock: '20', sale_price: 'SR61.00', retail_price: 'SR61.00' },
    { sku_code: 'I7', sku_sale_attr: 'S', stock: '20', sale_price: 'SR56.00', retail_price: 'SR56.00' },
    { sku_code: 'I7b', sku_sale_attr: 'M', stock: '20', sale_price: 'SR1,056.00', retail_price: 'SR1,056.00' },
  ],
};

/**
 * Fakes SHEIN's share pages and crawlora.net. `products`: goods_id → an answer (or a function returning a Response);
 * `slow`: crawlora answers once it resolves. → { calls } (crawlora's calls, in order)
 */
function fakeShein({ pages = {}, products = {}, slow } = {}) {
  const calls = [];
  const fetch = vi.fn(async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === 'onelink.shein.com') {
      expect(init.redirect).toBe('manual');
      const html = pages[url.pathname];
      return html ? new Response(html, { status: 200, headers: { 'Content-Type': 'text/html' } }) : new Response('', { status: 404 });
    }
    if (url.hostname === 'api.crawlora.net') {
      calls.push(`${url.pathname}?${url.searchParams}`);
      expect(init.headers['x-api-key']).toBe(CRAWLORA_KEY);
      if (slow) await slow;
      const answer = products[url.searchParams.get('goods_id')];
      if (typeof answer === 'function') return answer(url);
      return answer ? ok(answer) : json({ code: 404, msg: 'Not Found', data: 'goods not found' }, 404);
    }
    throw new Error(`unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetch);
  return { calls, fetch };
}

const PRODUCT_LINK = 'https://onelink.shein.com/64/prod123abc?shc=2_TEST';
const BAG_LINK = 'https://onelink.shein.com/64/bag123abcd?shc=2_TEST';
const SHARED_MESSAGE = `Calvornis قميص رجالي رسمي كاجوال
لقد اكتشفت منتجات رائعة على موقع شي إن، تعالوا وتحققوا منها!
${PRODUCT_LINK}`;

/** crawlora holds its answer until `release()`. */
function slowProvider() {
  let release;
  const slow = new Promise((resolve) => {
    release = resolve;
  });
  return { slow, release };
}

const jobUrl = (id) => `/api/admin/shein/jobs/${encodeURIComponent(id)}`;

/** Asks for a reading like the page does, until it is over. */
async function settled(client, id) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const res = await client.get(jobUrl(id));
    if (res.body.job?.state !== 'pending') return res;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`${id} is still being read`);
}

const PREVIEW_IMAGE = 'https://img.ltwebstatic.com/v4/j/dps/PS202612082221/2eb4dee7.jpg';
const standardPages = {
  '/64/prod123abc': sharePage(productDeeplink('568352021'), { title: 'Calvornis قميص رجالي رسمي &amp; كاجوال', image: PREVIEW_IMAGE }),
  '/64/bag123abcd': sharePage(bagDeeplink()),
};

describe('«تسعير شي إن» — reading a SHEIN product', () => {
  let owner;
  beforeEach(async () => {
    owner = await adminClient(['owner'], 'salma', 'Salma Owner');
    await owner.patch('/api/admin/shein/key').send({ apiKey: CRAWLORA_KEY });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is for the members allowed to use it', async () => {
    fakeShein();
    const accountant = await adminClient(['accountant'], 'mariam');
    expect((await accountant.get('/api/admin/shein')).status).toBe(403);
    expect((await accountant.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK })).status).toBe(403);

    const res = await owner.get('/api/admin/shein');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      connected: true,
      rate: null,
      plans: [],
      store: { country: 'SA', currency: 'SAR', label: 'شي إن السعودية' },
      key: { hint: '••••4c0d', updatedAt: expect.any(String), unreadable: false },
    });

    // «خطط الديبوزيت» come with the rate: the quotes show the total under each
    await owner.put('/api/admin/orders/deposit-plans').send({ plans: [{ percent: 75, rate: 13 }, { percent: 50, rate: 14 }] });
    expect((await owner.get('/api/admin/shein')).body.plans).toEqual([
      { percent: 50, rate: 14 },
      { percent: 75, rate: 13 },
    ]);
  });

  it('reads a product from the message the SHEIN app shares: in riyals, every size in order, its Arabic name', async () => {
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT } });

    const res = await owner.post('/api/admin/shein/lookup').send({ link: SHARED_MESSAGE });
    expect(res.status).toBe(200);
    // the share page said which product: asked by its id, from the Saudi store
    expect(calls).toEqual([crawloraCall('568352021')]);

    // crawlora answered quickly: the reading is over in the same request
    const { job } = res.body;
    expect(job).toMatchObject({ id: 'product:SA:568352021', kind: 'product', state: 'ready', result: { kind: 'product', cached: false } });
    expect(job.preview).toBeUndefined(); // read already: the product itself is there
    const { product } = job.result;
    expect(product).toMatchObject({
      goodsId: '568352021',
      name: 'Calvornis قميص رجالي رسمي & كاجوال', // the shared link's, not crawlora's English one
      link: 'https://ar.shein.com/product-p-568352021.html',
      price: { sale: 54, retail: 60 },
      color: 'Black',
      inStock: true,
      stock: 100,
      measurements: [],
      details: [],
    });
    expect(product.sizes.map((size) => [size.label, size.price, size.inStock])).toEqual([
      ['XS', 56, true],
      ['S', 56, true],
      ['M', 1056, true],
      ['L', 61, true],
      ['XL', 54, false],
      ['XXL', 57, true],
    ]);
    // only https photos (http ones of SHEIN's image host are moved to https; anything else is dropped)
    expect(product.images).toEqual(PRODUCT.images.slice(0, 2));
    expect(product.colors).toEqual([
      { goodsId: '543121121', name: 'Army Green', image: 'https://img.ltwebstatic.com/v4/j/pi/2026/07/30/b2/green.jpg' },
      { goodsId: '568352021', name: 'Black', image: 'https://img.ltwebstatic.com/v4/j/pi/2026/09/16/aa/black.jpg' },
    ]);

    // another colour, by its id (no shared link: crawlora's English name)
    fakeShein({ products: { 543121121: { ...PRODUCT, goods_id: '543121121', goods_name: 'Manfinity Plaid Shirt' } } });
    const colour = await owner.post('/api/admin/shein/products/543121121').send({});
    expect(colour.body.job.result.product).toMatchObject({ goodsId: '543121121', name: 'Manfinity Plaid Shirt', color: 'Army Green' });
  });

  it('opens the same product again for free, and reads SHEIN again only when asked', async () => {
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT } });

    const first = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    const again = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(again.body.job).toMatchObject({ state: 'ready', result: { cached: true, fetchedAt: first.body.job.result.fetchedAt } });
    // the same product by its id (another colour of it) is the same reading
    const byId = await owner.post('/api/admin/shein/products/568352021').send({});
    expect(byId.body.job).toMatchObject({ id: 'product:SA:568352021', state: 'ready', result: { cached: true } });
    expect(calls).toHaveLength(1);
    // kept 12 hours
    const kept = await SheinCache.findById('product:SA:568352021').lean();
    expect(kept.expiresAt - kept.fetchedAt).toBe(12 * 60 * 60_000);

    const fresh = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK, fresh: true });
    expect(fresh.body.job.result.cached).toBe(false);
    expect(calls).toHaveLength(2);
  });

  it('reads SHEIN in the background when it is slow: the photo and name at once, and whoever pastes it joins in', async () => {
    const { slow, release } = slowProvider();
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT }, slow });
    const member = await adminClient(['owner'], 'hoda', 'Hoda Owner');

    const started = await owner.post('/api/admin/shein/lookup').send({ link: SHARED_MESSAGE });
    expect(started.status).toBe(200);
    expect(started.body.job).toMatchObject({ kind: 'product', state: 'pending', preview: { name: 'Calvornis قميص رجالي رسمي & كاجوال', image: PREVIEW_IMAGE } });
    expect(started.body.job.result).toBeUndefined();
    const { id } = started.body.job;

    // pasted again (by anyone) while SHEIN is read: the same reading, nothing spent twice
    const joined = await member.post('/api/admin/shein/lookup').send({ link: `شوفي ده ${PRODUCT_LINK}` });
    expect(joined.body.job).toMatchObject({ id, state: 'pending', startedAt: started.body.job.startedAt });
    expect((await owner.get(jobUrl(id))).body.job.preview).toEqual(started.body.job.preview);
    expect(calls).toHaveLength(1);

    release();
    const done = await settled(owner, id);
    expect(done.body.job).toMatchObject({ id, state: 'ready', result: { cached: false } });
    expect(done.body.job.preview).toBeUndefined();
    expect(calls).toHaveLength(1);
  });

  it('keeps why a reading failed for the page waiting on it, and reads again only when asked', async () => {
    const { slow, release } = slowProvider();
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: () => json({ code: 402, msg: 'insufficient credits' }, 402) }, slow });

    const started = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(started.body.job.state).toBe('pending');
    release();
    const failed = await settled(owner, started.body.job.id);
    expect(failed.body.job).toMatchObject({ state: 'failed', error: { status: 503, code: 'SHEIN_QUOTA' } });
    expect(failed.body.job.result).toBeUndefined();
    expect(calls).toHaveLength(1);

    // asking where it is never reads SHEIN; pasting it again does
    await owner.get(jobUrl(started.body.job.id));
    expect(calls).toHaveLength(1);
    await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(calls).toHaveLength(2);
  });

  it('gives up a reading cut off on the way (the server restarted) and reads it again when pasted', async () => {
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT } });
    const longAgo = new Date(Date.now() - 5 * 60_000);
    await SheinCache.create({ _id: 'product:SA:568352021', kind: 'product', status: 'pending', startedAt: longAgo, expiresAt: new Date(Date.now() + 60_000) });

    const stuck = await owner.get(jobUrl('product:SA:568352021'));
    expect(stuck.body.job).toMatchObject({ state: 'failed', error: { status: 504, code: 'SHEIN_TIMEOUT' } });

    const again = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(again.body.job).toMatchObject({ state: 'ready', result: { cached: false } });
    expect(calls).toHaveLength(1);
  });

  it('refuses a bag link, a link from another store, and a link it cannot find a product in — before spending anything', async () => {
    const { calls } = fakeShein({
      pages: {
        ...standardPages,
        '/64/uae123abc': sharePage(productDeeplink('568352021'), { country: 'AE' }),
        '/64/egbag1234': sharePage(bagDeeplink('EG'), { country: 'EG' }),
      },
    });

    const bag = await owner.post('/api/admin/shein/lookup').send({ link: BAG_LINK });
    expect(bag.status).toBe(422);
    expect(bag.body.code).toBe('SHEIN_BAG_LINK');
    expect((await owner.post('/api/admin/shein/lookup').send({ link: 'https://onelink.shein.com/64/egbag1234' })).body.code).toBe('SHEIN_BAG_LINK');

    const uae = await owner.post('/api/admin/shein/lookup').send({ link: 'https://onelink.shein.com/64/uae123abc' });
    expect(uae.body.code).toBe('SHEIN_WRONG_STORE');
    expect(uae.body.message).toContain('الإمارات');

    // the share page could not be read (SHEIN changed it, or it is down): no id to ask by
    const unknown = await owner.post('/api/admin/shein/lookup').send({ link: 'https://onelink.shein.com/64/gone12345' });
    expect(unknown.status).toBe(422);
    expect(unknown.body.code).toBe('SHEIN_NOT_FOUND');
    expect(calls).toHaveLength(0);
  });

  it('refuses prices that are not in riyals, and keeps nothing of them', async () => {
    fakeShein({ pages: standardPages, products: { 568352021: { ...PRODUCT, sale_price: '$14.38' } } });
    const res = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(res.body.job).toMatchObject({ state: 'failed', error: { status: 422, code: 'SHEIN_WRONG_STORE' } });
    expect(await SheinCache.countDocuments({ data: { $exists: true } })).toBe(0);
  });

  it('reads a product page link directly, by its id', async () => {
    const skus = ['XL', 'XS', 'M', 'XXL'].map((size, index) => ({ sku_code: `k${index}`, sku_sale_attr: size, stock: '5', sale_price: 'SR80.00' }));
    const { calls } = fakeShein({ products: { 12345678: { ...PRODUCT, goods_id: '12345678', sizes: [], skus } } });
    const res = await owner.post('/api/admin/shein/lookup').send({ link: 'ar.shein.com/Floral-Dress-p-12345678.html?src=x' });
    expect(res.status).toBe(200);
    expect(res.body.job.id).toBe('product:SA:12345678');
    // without SHEIN's own size list: a size chart's order
    expect(res.body.job.result.product.sizes.map((size) => size.label)).toEqual(['XS', 'M', 'XL', 'XXL']);
    expect(calls).toEqual([crawloraCall('12345678')]);
  });

  it('accepts only SHEIN links', async () => {
    const { calls } = fakeShein();
    for (const link of ['', 'https://evil.com/p-12345678.html', 'مفيش لينك هنا', 'javascript:alert(1)']) {
      const res = await owner.post('/api/admin/shein/lookup').send({ link });
      expect(res.status, link).toBe(422);
      expect(res.body.errors[0].field).toBe('link');
    }
    expect((await owner.post('/api/admin/shein/products/abc').send({})).status).toBe(422);
    expect((await owner.get(jobUrl('bag:abcdefghijabcdefghijabcdefghij12'))).status).toBe(422);
    expect((await owner.get(jobUrl('product:SA:1234$ne'))).status).toBe(422);
    const gone = await owner.get(jobUrl('product:SA:99999999'));
    expect(gone.status).toBe(404);
    expect(gone.body.code).toBe('SHEIN_JOB_GONE');
    expect(calls).toHaveLength(0);
  });

  it("explains crawlora refusing, in words the team understands (never its own text)", async () => {
    const answers = {
      key: [json({ code: 401, msg: 'Authentication Failed', data: 'api key is not found' }, 401), 503, 'SHEIN_KEY_INVALID'],
      credits: [json({ code: 402, msg: 'Payment Required', data: 'insufficient credits' }, 402), 503, 'SHEIN_QUOTA'],
      busy: [json({ code: 429, msg: 'Too Many Requests' }, 429), 429, 'SHEIN_BUSY'],
      missing: [json({ code: 404, msg: 'Not Found' }, 404), 422, 'SHEIN_NOT_FOUND'],
      down: [json({ code: 500, msg: 'Internal Server Error' }, 500), 502, 'SHEIN_UNAVAILABLE'],
      garbage: [new Response('<html>oops</html>', { status: 200 }), 502, 'SHEIN_UNAVAILABLE'],
    };
    for (const [name, [answer, status, code]] of Object.entries(answers)) {
      fakeShein({ products: { 123456: () => answer.clone() } });
      const res = await owner.post('/api/admin/shein/products/123456').send({});
      expect(res.status, name).toBe(200);
      expect(res.body.job, name).toMatchObject({ state: 'failed', error: { status, code } });
      expect(res.body.job.error.message, name).toMatch(/[؀-ۿ]/);
      await SheinCache.deleteMany({}); // the next answer is read, not the kept failure
    }
  });
});

describe('«تسعير شي إن» — the riyal rate', () => {
  it('is set by the owner only, in Arabic digits too, and logged', async () => {
    const owner = await adminClient(['owner'], 'salma', 'Salma Owner');
    const accountant = await adminClient(['accountant'], 'mariam');

    expect((await accountant.patch('/api/admin/shein/rate').send({ sarRate: 13 })).status).toBe(403);
    const typo = await owner.patch('/api/admin/shein/rate').send({ sarRate: '1325' });
    expect(typo.status).toBe(422);
    expect(typo.body.errors[0].field).toBe('sarRate');

    const saved = await owner.patch('/api/admin/shein/rate').send({ sarRate: '١٣٫٢٥' });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ rate: 13.25 });
    expect((await owner.get('/api/admin/shein')).body.rate).toBe(13.25);

    const log = await owner.get('/api/admin/activity');
    expect(log.body.items[0]).toMatchObject({ action: 'settings.updated', details: { changed: ['sarRate'] } });
  });
});

describe('the SHEIN share page', () => {
  it('tells a product from a bag and finds the store', () => {
    expect(parseSharePage(sharePage(productDeeplink('568352021')))).toEqual({ kind: 'product', goodsId: '568352021', country: 'SA', preview: null });
    expect(parseSharePage(standardPages['/64/prod123abc']).preview).toEqual({ name: 'Calvornis قميص رجالي رسمي & كاجوال', image: PREVIEW_IMAGE });
    // a photo from anywhere but SHEIN's image host is dropped; HTML in the title too
    const odd = sharePage(productDeeplink('568352021'), { title: '&lt;b&gt;قميص&lt;/b&gt; &#x1F455;', image: 'https://evil.example/x.jpg' });
    expect(parseSharePage(odd).preview).toEqual({ name: 'قميص 👕', image: null });
    expect(parseSharePage(sharePage(bagDeeplink('SA')))).toEqual({ kind: 'bag', shareId: 'gTESTGROUP', country: 'SA' });
    expect(parseSharePage(sharePage('sheinlink://applink/goods?data=%7B%22goods_id%22%3A%22x%22%7D', { country: 'KW' }))).toEqual({ kind: 'unknown', country: 'KW' });
    expect(parseSharePage('<html>changed</html>')).toEqual({ kind: 'unknown', country: null });
  });
});

describe('«تسعير شي إن» — the key, set from the dashboard', () => {
  let owner;
  beforeEach(async () => {
    owner = await adminClient(['owner'], 'salma', 'Salma Owner');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('nothing is read until the owner pastes it; it is saved encrypted and never sent back', async () => {
    const before = await owner.get('/api/admin/shein');
    expect(before.body).toMatchObject({ connected: false, key: { hint: null } });
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT } });
    const unread = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(unread.body.job).toMatchObject({ state: 'failed', error: { status: 503, code: 'SHEIN_NOT_CONFIGURED' } });
    expect(calls).toHaveLength(0);

    const saved = await owner.patch('/api/admin/shein/key').send({ apiKey: `  ${CRAWLORA_KEY}\n` });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ connected: true, key: { hint: '••••4c0d' } });
    expect(JSON.stringify(saved.body)).not.toContain(CRAWLORA_KEY);
    expect(JSON.stringify((await owner.get('/api/admin/shein')).body)).not.toContain(CRAWLORA_KEY);
    const doc = await ProviderKey.findById('crawlora').lean();
    expect(JSON.stringify(doc)).not.toContain('0123456789abcdef');

    // the failure of the reading without a key is forgotten: pasted again, it is read
    const read = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(read.body.job.state).toBe('ready');
    expect(calls).toHaveLength(1);

    const log = await owner.get('/api/admin/activity');
    expect(log.body.items[0]).toMatchObject({ action: 'settings.updated', details: { changed: ['crawloraApiKey'] } });

    const removed = await owner.delete('/api/admin/shein/key');
    expect(removed.body).toMatchObject({ connected: false, key: { hint: null } });
    expect(await ProviderKey.countDocuments()).toBe(0);
  });

  it('only the owner sets it, and only something that looks like a key', async () => {
    const team = await adminClient(['purchasing'], 'nour');
    expect((await team.patch('/api/admin/shein/key').send({ apiKey: CRAWLORA_KEY })).status).toBe(403);
    expect((await team.delete('/api/admin/shein/key')).status).toBe(403);

    expect((await owner.patch('/api/admin/shein/key').send({ apiKey: 'short' })).status).toBe(422);
    expect((await owner.patch('/api/admin/shein/key').send({ apiKey: 'crawlora_has spaces inside 0123456789' })).status).toBe(422);
    expect((await owner.patch('/api/admin/shein/key').send({ apiKey: CRAWLORA_KEY, extra: 1 })).status).toBe(422);
    expect(await ProviderKey.countDocuments()).toBe(0);
  });
});
