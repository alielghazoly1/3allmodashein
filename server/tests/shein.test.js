import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminClient } from './helpers.js';
import { SheinCache } from '../src/models/SheinCache.js';
import { ProviderKey } from '../src/models/ProviderKey.js';
import { parseSharePage } from '../src/services/shein/shareLinks.js';

/*
 * «تسعير شي إن» — SHEIN is never reached: the share pages (onelink.shein.com) and the provider's answers
 * (shein-scraper.omkar.cloud) are faked below, shaped like the real ones.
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

const sar = (amount) => ({ amount, currency: 'SAR', amount_usd: amount / 3.75, formatted: `SR${amount}` });

const PRODUCT = {
  locale: { country: 'sa', host: 'ar.shein.com', language: 'ar', currency: 'SAR' },
  goods_id: '568352021',
  sku: 'sz2512081234',
  name: 'Calvornis قميص رجالي رسمي كاجوال',
  // SHEIN's real address: the Arabic title, percent-encoded (hundreds of characters)
  link: 'https://ar.shein.com/Calvornis-%D9%82%D9%85%D9%8A%D8%B5-%D8%B1%D8%AC%D8%A7%D9%84%D9%8A-p-568352021.html',
  category: { id: '1', name: 'قمصان رجالي', breadcrumb: [] },
  pricing: { retail_price: sar(120), sale_price: sar(99.5), discount_percent: 17 },
  rating: 4.83,
  reviews_count: 120,
  in_stock: true,
  stock: 40,
  images: ['https://img.ltwebstatic.com/a.jpg', 'https://img.ltwebstatic.com/b.jpg', 'http://insecure.example/c.jpg', 'javascript:alert(1)'],
  colors: [
    { name: 'أزرق', goods_id: '568352021', sku: 'sz1', image: 'https://img.ltwebstatic.com/blue.jpg', link: 'https://ar.shein.com/p-568352021.html' },
    { name: 'أبيض', goods_id: '568352022', sku: 'sz2', image: 'https://img.ltwebstatic.com/white.jpg', link: 'https://ar.shein.com/p-568352022.html' },
  ],
  options: [
    { name: 'لون', attr_id: '27', is_main: true, values: [{ value: 'أزرق', value_id: '1', goods_id: '568352021' }] },
    { name: 'مقاس', attr_id: '87', is_main: false, values: [{ value: 'S' }, { value: 'M' }, { value: 'L' }] },
  ],
  // in no particular order, like SHEIN's answers (XXL, XS, XL, L…)
  sizes: [
    { size: 'L', sku_code: 'I8mo3', stock: 25, in_stock: true, price: sar(104) },
    { size: 'S', sku_code: 'I8mo1', stock: 0, in_stock: false, price: sar(99.5) },
    { size: 'M', sku_code: 'I8mo2', stock: 3, in_stock: true, price: sar(99.5) },
  ],
  // like SHEIN's: the measurement names keep a trailing space, the values a leading one
  size_guide: {
    size_guide_link: 'https://ar.shein.com/size-guide',
    measurements: [
      { attr_id: '87', attr_name: 'مقاس', attr_value_id: '568', attr_value_name: 'S', attr_value_name_en: 'S', 'قياس الصدر ': ' 112 cm', 'الطول ': ' 72 cm' },
      { attr_id: '87', attr_name: 'مقاس', attr_value_id: '417', attr_value_name: 'M', attr_value_name_en: 'M', 'قياس الصدر ': ' 116 cm', 'الطول ': ' 74 cm' },
    ],
  },
  attributes: [
    { name: 'المواد', value: 'البوليستر' },
    { name: 'ارشادات العناية', value: 'غسيل يدوي، لا يستخدم التنظيف الجاف' },
  ],
  store: { code: 'x1', name: 'Calvornis', logo: '', link: '', products_count: 300 },
};

const BAG = {
  share: { link: 'x', group_id: 'gTESTGROUP', shc: '2_TEST', country: 'SA', title: 'سلة', comment: '', image: '', landing_link: '' },
  locale: { country: 'sa', host: 'm.shein.com', language: 'ar', currency: 'SAR' },
  share_title: 'العناصر التي تمت مشاركتها بواسطة S***a',
  sharer: { initial: 'S***a', user_id: '987654321' },
  summary: { items_count: 2, available: 1, out_of_stock: 1, unavailable: 0, total_sale_amount: 106.82, currency: 'SAR' },
  items: [
    {
      goods_id: '447043897',
      sku: 'se2604161148',
      sku_code: 'I8mo1c5p63bdcj',
      name: 'فستان رمادي',
      link: 'https://ar.shein.com/product-p-447043897.html',
      image: 'https://img.ltwebstatic.com/dress.jpg',
      selected_options: 'رمادي / M',
      options: ['رمادي', 'M'],
      availability: 'available',
      in_stock: true,
      stock: 999,
      pricing: { sale_price: sar(106.82), retail_price: sar(109), discount_percent: 2, discount_amount: sar(2.18) },
      is_quick_ship: false,
      store: { code: 'a', brand_code: 'b', mall_code: 'c' },
      other_options_available: true,
    },
    {
      goods_id: '447043898',
      sku_code: 'I8mo1c5p63bdck',
      name: 'شنطة',
      link: 'javascript:alert(1)',
      image: 'https://img.ltwebstatic.com/bag.jpg',
      selected_options: 'أسود',
      options: [],
      availability: 'out_of_stock',
      in_stock: false,
      stock: 0,
      pricing: { sale_price: sar(45), retail_price: sar(45) },
      other_options_available: false,
    },
  ],
};

const QUOTA_HEADERS = {
  'X-RateLimit-Requests-Limit': '200',
  'X-RateLimit-Requests-Remaining': '187',
  'X-RateLimit-Requests-Reset': String(Math.floor(Date.UTC(2027, 0, 1) / 1000)),
};

const json = (body, status = 200, headers = QUOTA_HEADERS) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/**
 * A fake internet: share pages by path, the provider's answers by product / bag link.
 * `calls` lists the provider calls (what costs from the monthly plan). `slow`: the provider answers only once it
 * resolves (SHEIN read live takes a minute or more).
 */
function fakeShein({ pages = {}, products = {}, bags = {}, fast = {}, refuse, slow, key = 'test-shein-key-0123456789' } = {}) {
  const calls = [];
  const fetch = vi.fn(async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === 'onelink.shein.com') {
      expect(init.redirect).toBe('manual');
      const html = pages[url.pathname];
      return html ? new Response(html, { status: 200, headers: { 'Content-Type': 'text/html' } }) : new Response('', { status: 404 });
    }
    if (url.hostname === 'api.crawlora.net') {
      calls.push(`crawlora ${url.pathname}?${url.searchParams}`);
      expect(init.headers['x-api-key']).toBe(CRAWLORA_KEY);
      const answer = fast[url.searchParams.get('goods_id')];
      if (typeof answer === 'function') return answer(url);
      return answer ? json({ code: 200, msg: 'OK', data: answer }) : json({ code: 404, msg: 'Not Found', data: 'goods not found' }, 404);
    }
    if (url.hostname === 'shein-scraper.omkar.cloud') {
      calls.push(`${url.pathname}?${url.searchParams}`);
      expect(init.headers['API-Key']).toBe(key);
      if (slow) await slow;
      if (refuse) return refuse(url);
      if (url.pathname === '/products/details') {
        const body = products[url.searchParams.get('product')];
        return body ? json(body) : json({ error: 'Product not found' }, 404);
      }
      if (url.pathname === '/cart/products') {
        const body = bags[url.searchParams.get('link')];
        return body ? json(body) : json({ error: 'Not a cart share link' }, 400);
      }
    }
    throw new Error(`unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetch);
  return { calls, fetch };
}

const CRAWLORA_KEY = 'crawlora_test0123456789abcdef4c0d';

/** crawlora.net's answer for the same shirt (2026-12-14, trimmed): English names, "SR" prices, sizes in any order. */
const FAST_PRODUCT = {
  goods_id: '568352021',
  goods_sn: 'sm260916162634892950389',
  goods_name: "Calvornis Men's Formal Casual Long Sleeve Shirt",
  category_name: 'Men Tops',
  sale_price: 'SR54.00',
  retail_price: 'SR54.00',
  images: [
    'https://img.ltwebstatic.com/v4/j/dps/PS202612082221/2eb4dee7_thumbnail_405x552.jpg',
    'https://img.ltwebstatic.com/v4/j/dps/PS202612082221/2eb4dee7_thumbnail_750x999.webp',
  ],
  color_variants: [
    { goods_id: '543121121', color_name: 'Army Green', color_image: 'http://img.ltwebstatic.com/v4/j/pi/2026/07/30/b2/green.jpg' },
    { goods_id: '568352021', color_name: 'Black', color_image: 'http://img.ltwebstatic.com/v4/j/pi/2026/09/16/aa/black.jpg' },
  ],
  sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((name, i) => ({ attr_id: 87, attr_name: 'Size', attr_value_id: 750 + i, attr_value_name: name })),
  skus: [
    { sku_code: 'I3', sku_sale_attr: 'XXL', stock: '20', sale_price: 'SR57.00', retail_price: 'SR57.00' },
    { sku_code: 'I6', sku_sale_attr: 'XS', stock: '20', sale_price: 'SR56.00', retail_price: 'SR56.00' },
    { sku_code: 'I1', sku_sale_attr: 'XL', stock: '0', sale_price: 'SR54.00', retail_price: 'SR54.00' },
    { sku_code: 'I6b', sku_sale_attr: 'L', stock: '20', sale_price: 'SR61.00', retail_price: 'SR61.00' },
    { sku_code: 'I7', sku_sale_attr: 'S', stock: '20', sale_price: 'SR56.00', retail_price: 'SR56.00' },
    { sku_code: 'I7b', sku_sale_attr: 'M', stock: '20', sale_price: 'SR56.00', retail_price: 'SR56.00' },
  ],
};

const PRODUCT_LINK = 'https://onelink.shein.com/64/prod123abc?shc=2_TEST';
const BAG_LINK = 'https://onelink.shein.com/64/bag123abcd?shc=2_TEST';
const SHARED_MESSAGE = `Calvornis قميص رجالي رسمي كاجوال
لقد اكتشفت منتجات رائعة على موقع شي إن، تعالوا وتحققوا منها!
${PRODUCT_LINK}`;

/** The provider holds its answer until `release()`. */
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

describe('«تسعير شي إن» — reading a SHEIN link', () => {
  let owner;
  beforeEach(async () => {
    owner = await adminClient(['owner'], 'salma', 'Salma Owner');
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
      quota: null,
      store: { country: 'SA', currency: 'SAR', label: 'شي إن السعودية' },
      fast: false,
      bags: true,
      keys: {
        omkar: { source: 'server', hint: '••••6789', updatedAt: null, unreadable: false },
        crawlora: { source: null, hint: null, updatedAt: null, unreadable: false },
      },
    });
  });

  it('reads a product from the message the SHEIN app shares, in riyals from the Saudi store, with every size', async () => {
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT } });

    const res = await owner.post('/api/admin/shein/lookup').send({ link: SHARED_MESSAGE });
    expect(res.status).toBe(200);
    // the share page said which product: asked by its id, always from the Saudi store in riyals
    expect(calls).toEqual(['/products/details?product=568352021&country=sa&currency=SAR&language=ar']);

    // SHEIN answered quickly: the reading is over in the same request
    const { job, quota } = res.body;
    expect(job).toMatchObject({ id: 'product:SA:568352021', kind: 'product', state: 'ready' });
    expect(new Date(job.startedAt).getTime()).toBeLessThanOrEqual(Date.now());
    const { result } = job;
    expect(result).toMatchObject({ kind: 'product', cached: false });
    expect(result.product).toMatchObject({
      goodsId: '568352021',
      name: 'Calvornis قميص رجالي رسمي كاجوال',
      link: 'https://ar.shein.com/product-p-568352021.html', // short: SHEIN finds it by its id
      price: { sale: 99.5, retail: 120, discountPercent: 17 },
      color: 'أزرق',
      store: 'Calvornis',
      rating: 4.8,
    });
    // only https images (never http or javascript:)
    expect(result.product.images).toEqual(['https://img.ltwebstatic.com/a.jpg', 'https://img.ltwebstatic.com/b.jpg']);
    // in the order of SHEIN's size list
    expect(result.product.sizes).toEqual([
      { key: 'I8mo1', label: 'S', inStock: false, stock: 0, price: 99.5 },
      { key: 'I8mo2', label: 'M', inStock: true, stock: 3, price: 99.5 },
      { key: 'I8mo3', label: 'L', inStock: true, stock: 25, price: 104 },
    ]);
    expect(result.product.colors.map((color) => color.name)).toEqual(['أزرق', 'أبيض']);
    // SHEIN's size chart and details, cleaned
    expect(result.product.measurements).toEqual([
      { size: 'S', values: [{ name: 'قياس الصدر', value: '112 cm' }, { name: 'الطول', value: '72 cm' }] },
      { size: 'M', values: [{ name: 'قياس الصدر', value: '116 cm' }, { name: 'الطول', value: '74 cm' }] },
    ]);
    expect(result.product.details).toEqual([
      { name: 'المواد', value: 'البوليستر' },
      { name: 'ارشادات العناية', value: 'غسيل يدوي، لا يستخدم التنظيف الجاف' },
    ]);
    expect(job.preview).toBeUndefined(); // read already: the product itself is there
    expect(quota).toEqual({ limit: 200, remaining: 187, resetsAt: '2027-01-01T00:00:00.000Z' });
    expect((await owner.get('/api/admin/shein')).body.quota).toEqual(quota);
  });

  it('opens the same link again for free, and reads SHEIN again only when asked', async () => {
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT } });

    const first = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    const again = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(again.body.job).toMatchObject({ state: 'ready', result: { cached: true, fetchedAt: first.body.job.result.fetchedAt } });
    // the same product by its id (a bag item's sizes, another colour) is the same reading
    const byId = await owner.post('/api/admin/shein/products/568352021').send({});
    expect(byId.body.job).toMatchObject({ id: 'product:SA:568352021', state: 'ready', result: { cached: true } });
    expect(calls).toHaveLength(1);

    const fresh = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK, fresh: true });
    expect(fresh.body.job.result.cached).toBe(false);
    expect(calls).toHaveLength(2);
    const freshById = await owner.post('/api/admin/shein/products/568352021').send({ fresh: true });
    expect(freshById.body.job.result.cached).toBe(false);
    expect(calls).toHaveLength(3);
  });

  it('reads SHEIN in the background when it is slow: the page asks, and whoever pastes the same link joins in', async () => {
    const { slow, release } = slowProvider();
    const { calls } = fakeShein({ pages: standardPages, bags: { [BAG_LINK]: BAG }, slow });
    const member = await adminClient(['owner'], 'hoda', 'Hoda Owner');

    const started = await owner.post('/api/admin/shein/lookup').send({ link: BAG_LINK });
    expect(started.status).toBe(200);
    expect(started.body.job).toMatchObject({ kind: 'bag', state: 'pending' });
    expect(started.body.job.result).toBeUndefined();
    expect(started.body.quota).toBeUndefined();
    const { id } = started.body.job;
    expect(id).toMatch(/^bag:[\w-]{32}$/);

    // the same bag pasted again (by anyone) while SHEIN is read: the same reading, nothing spent twice
    const joined = await member.post('/api/admin/shein/lookup').send({ link: `شوفي السلة دي ${BAG_LINK}` });
    expect(joined.body.job).toMatchObject({ id, state: 'pending', startedAt: started.body.job.startedAt });
    expect((await owner.get(jobUrl(id))).body.job.state).toBe('pending');
    expect(calls).toHaveLength(1);

    release();
    const done = await settled(owner, id);
    expect(done.status).toBe(200);
    expect(done.body.job).toMatchObject({ id, kind: 'bag', state: 'ready', result: { kind: 'bag', cached: false } });
    expect(done.body.job.result.bag.items).toHaveLength(2);
    expect(done.body.quota).toEqual({ limit: 200, remaining: 187, resetsAt: '2027-01-01T00:00:00.000Z' });
    expect(calls).toHaveLength(1);
  });

  it('keeps why a reading failed for the page waiting on it, and reads again only when asked', async () => {
    const { slow, release } = slowProvider();
    const quotaOver = json({ code: 'quota_exceeded', message: 'x', renews_at: '2027-01-01T00:00:00Z' }, 429);
    const { calls } = fakeShein({ pages: standardPages, slow, refuse: () => quotaOver.clone() });

    const started = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(started.body.job.state).toBe('pending');
    release();
    const failed = await settled(owner, started.body.job.id);
    expect(failed.body.job).toMatchObject({ state: 'failed', error: { status: 503, code: 'SHEIN_QUOTA' } });
    expect(failed.body.job.error.message).toMatch(/[؀-ۿ]/);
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

  it("the customers' tool: shows the product's name and photo at once, while SHEIN is read", async () => {
    const { slow, release } = slowProvider();
    fakeShein({ pages: standardPages, products: { 568352021: PRODUCT }, slow });

    const started = await owner.post('/api/admin/shein/lookup').send({ link: SHARED_MESSAGE, productOnly: true });
    expect(started.status).toBe(200);
    expect(started.body.job).toMatchObject({ state: 'pending', preview: { name: 'Calvornis قميص رجالي رسمي & كاجوال', image: PREVIEW_IMAGE } });
    // the page asks again: the preview is still there
    expect((await owner.get(jobUrl(started.body.job.id))).body.job.preview).toEqual(started.body.job.preview);

    release();
    const done = await settled(owner, started.body.job.id);
    expect(done.body.job.state).toBe('ready');
    expect(done.body.job.preview).toBeUndefined();
  });

  it("the customers' tool: products only — a bag link is refused before anything is spent", async () => {
    const { calls } = fakeShein({ pages: standardPages, bags: { [BAG_LINK]: BAG } });
    const res = await owner.post('/api/admin/shein/lookup').send({ link: BAG_LINK, productOnly: true });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('SHEIN_BAG_LINK');
    expect(calls).toHaveLength(0);

    // a link we couldn't read beforehand is asked as a product only, never as a bag
    const unknown = fakeShein({ pages: {} });
    const asked = await owner.post('/api/admin/shein/lookup').send({ link: BAG_LINK, productOnly: true });
    expect(asked.body.job).toMatchObject({ state: 'failed', error: { code: 'SHEIN_NOT_FOUND' } });
    expect(unknown.calls).toEqual([`/products/details?${new URLSearchParams({ product: BAG_LINK, country: 'sa', currency: 'SAR', language: 'ar' })}`]);
  });

  it('reads a shared bag: what the customer picked, nothing about who shared it', async () => {
    const { calls } = fakeShein({ pages: standardPages, bags: { [BAG_LINK]: BAG } });

    const res = await owner.post('/api/admin/shein/lookup').send({ link: BAG_LINK });
    expect(res.status).toBe(200);
    expect(calls).toEqual([`/cart/products?${new URLSearchParams({ link: BAG_LINK, currency: 'SAR', language: 'ar' })}`]);

    const { bag } = res.body.job.result;
    expect(res.body.job.result.kind).toBe('bag');
    expect(bag.items).toHaveLength(2);
    expect(bag.items[0]).toMatchObject({
      goodsId: '447043897',
      name: 'فستان رمادي',
      options: ['رمادي', 'M'],
      availability: 'available',
      price: { sale: 106.82, retail: 109, discountPercent: 2 },
      otherOptions: true,
    });
    expect(bag.items[1]).toMatchObject({ options: ['أسود'], availability: 'out_of_stock', link: null, price: { sale: 45, retail: null } });
    // the sharer's SHEIN account, and the title of the share (it names them)
    expect(JSON.stringify(res.body)).not.toContain('987654321');
    expect(JSON.stringify(res.body)).not.toContain('S***a');
    expect(Object.keys(bag)).toEqual(['items']);
  });

  it('refuses a link from another SHEIN store before spending anything', async () => {
    const { calls } = fakeShein({
      pages: {
        '/64/prod123abc': sharePage(productDeeplink('568352021'), { country: 'AE' }),
        '/64/bag123abcd': sharePage(bagDeeplink('EG'), { country: 'EG' }),
      },
    });

    const product = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(product.status).toBe(422);
    expect(product.body.code).toBe('SHEIN_WRONG_STORE');
    expect(product.body.message).toContain('الإمارات');

    const bag = await owner.post('/api/admin/shein/lookup').send({ link: BAG_LINK });
    expect(bag.body.code).toBe('SHEIN_WRONG_STORE');
    expect(bag.body.message).toContain('مصر');
    expect(calls).toHaveLength(0);
  });

  it('refuses prices that are not in riyals, and a bag from another store', async () => {
    const aed = { amount: 99.5, currency: 'AED' };
    fakeShein({
      pages: standardPages,
      products: { 568352021: { ...PRODUCT, pricing: { sale_price: aed, retail_price: aed } } },
      bags: { [BAG_LINK]: { ...BAG, locale: { ...BAG.locale, country: 'ae' } } },
    });

    const product = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(product.body.job).toMatchObject({ state: 'failed', error: { status: 422, code: 'SHEIN_WRONG_STORE' } });
    const bag = await owner.post('/api/admin/shein/lookup').send({ link: BAG_LINK });
    expect(bag.body.job).toMatchObject({ state: 'failed', error: { code: 'SHEIN_WRONG_STORE' } });
    expect(bag.body.job.error.message).toContain('الإمارات');
    // nothing wrong is kept
    expect(await SheinCache.countDocuments({ status: 'ready', _id: /^(product|bag)/ })).toBe(0);
    expect(await SheinCache.countDocuments({ data: { $exists: true }, _id: /^(product|bag)/ })).toBe(0);
  });

  it('reads a product page link directly, by its id', async () => {
    const sizes = ['XL', 'XS', 'M', 'XXL'].map((size, index) => ({ size, sku_code: `k${index}`, stock: 5, in_stock: true, price: sar(80) }));
    const { calls } = fakeShein({ products: { 12345678: { ...PRODUCT, goods_id: '12345678', options: [], sizes } } });
    const res = await owner.post('/api/admin/shein/lookup').send({ link: 'ar.shein.com/Floral-Dress-p-12345678.html?src=x' });
    expect(res.status).toBe(200);
    expect(res.body.job.id).toBe('product:SA:12345678');
    // without SHEIN's own size list: a size chart's order
    expect(res.body.job.result.product.sizes.map((size) => size.label)).toEqual(['XS', 'M', 'XL', 'XXL']);
    expect(calls).toEqual(['/products/details?product=12345678&country=sa&currency=SAR&language=ar']);
  });

  it('accepts only SHEIN links', async () => {
    const { calls } = fakeShein();
    for (const link of ['', 'https://evil.com/p-12345678.html', 'مفيش لينك هنا', 'javascript:alert(1)']) {
      const res = await owner.post('/api/admin/shein/lookup').send({ link });
      expect(res.status, link).toBe(422);
      expect(res.body.errors[0].field).toBe('link');
    }
    expect((await owner.post('/api/admin/shein/products/abc').send({})).status).toBe(422);
    expect((await owner.get(jobUrl('quota'))).status).toBe(422);
    expect((await owner.get(jobUrl('product:SA:1234$ne'))).status).toBe(422);
    const gone = await owner.get(jobUrl('product:SA:99999999'));
    expect(gone.status).toBe(404);
    expect(gone.body.code).toBe('SHEIN_JOB_GONE');
    expect(calls).toHaveLength(0);
  });

  it('explains the provider refusing, in words the team understands', async () => {
    const answers = {
      quota_exceeded: [json({ code: 'quota_exceeded', message: 'x', requests_limit: 200, requests_used: 200, renews_at: '2027-01-01T00:00:00Z' }, 429), 503, 'SHEIN_QUOTA'],
      invalid_api_key: [json({ code: 'invalid_api_key', message: 'x' }, 401, {}), 503, 'SHEIN_KEY_INVALID'],
      rate_limited: [json({ code: 'rate_limited', retry_after_seconds: 1 }, 429), 429, 'SHEIN_BUSY'],
      upstream: [json({ code: 'upstream_unavailable' }, 502), 502, 'SHEIN_UNAVAILABLE'],
      not_found: [json({ error: 'Product not found' }, 404), 422, 'SHEIN_NOT_FOUND'],
      scraper_not_found: [json({ code: 'not_found', message: 'Product not found' }, 404), 422, 'SHEIN_NOT_FOUND'],
      wrong_address: [json({ code: 'not_found', message: 'Path does not exist' }, 404), 502, 'SHEIN_UNAVAILABLE'],
    };
    for (const [name, [answer, status, code]] of Object.entries(answers)) {
      fakeShein({ pages: standardPages, refuse: () => answer.clone() });
      const res = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
      expect(res.status, name).toBe(200);
      expect(res.body.job.state, name).toBe('failed');
      expect(res.body.job.error, name).toMatchObject({ status, code });
      expect(res.body.job.error.message, name).toMatch(/[؀-ۿ]/); // Arabic, never the provider's text
      await SheinCache.deleteMany({ _id: { $ne: 'quota' } }); // the next answer is read, not the kept failure
    }
    // the plan's counter follows the provider's answers, refusals included
    expect((await owner.get('/api/admin/shein')).body.quota).toMatchObject({ remaining: 187 });
  });

  it('still works when the share page cannot be read (SHEIN changed it, or it is down)', async () => {
    const { calls } = fakeShein({ pages: {}, products: { [PRODUCT_LINK]: PRODUCT } });
    const res = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(res.status).toBe(200);
    expect(res.body.job).toMatchObject({ kind: 'product', state: 'ready' });
    expect(res.body.job.id).toMatch(/^link:[\w-]{32}$/);
    expect(res.body.job.result.product.goodsId).toBe('568352021');
    expect(calls).toEqual([`/products/details?${new URLSearchParams({ product: PRODUCT_LINK, country: 'sa', currency: 'SAR', language: 'ar' })}`]);

    // the product is known by its id now (another colour of it, a bag item…): nothing read twice
    const byId = await owner.post('/api/admin/shein/products/568352021').send({});
    expect(byId.body.job).toMatchObject({ state: 'ready', result: { cached: true } });
    expect(calls).toHaveLength(1);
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

describe('«تسعير شي إن» — the provider key, set from the dashboard', () => {
  const DASHBOARD_KEY = 'ok_dashboard0123456789abcdef59a5';
  let owner;
  beforeEach(async () => {
    owner = await adminClient(['owner'], 'salma', 'Salma Owner');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('the server key is used until the owner pastes one; theirs is saved encrypted and never sent back', async () => {
    const before = await owner.get('/api/admin/shein');
    expect(before.body).toMatchObject({ connected: true, keys: { omkar: { source: 'server', hint: '••••6789' } } });

    const saved = await owner.patch('/api/admin/shein/keys/omkar').send({ apiKey: `  ${DASHBOARD_KEY}\n` });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ connected: true, keys: { omkar: { source: 'dashboard', hint: '••••59a5' } } });
    expect(JSON.stringify(saved.body)).not.toContain(DASHBOARD_KEY);
    expect(JSON.stringify((await owner.get('/api/admin/shein')).body)).not.toContain(DASHBOARD_KEY);

    // encrypted at rest
    const doc = await ProviderKey.findById('shein').lean();
    expect(JSON.stringify(doc)).not.toContain(DASHBOARD_KEY);
    expect(JSON.stringify(doc)).not.toContain('0123456789abcdef');

    // the provider is called with it
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT }, key: DASHBOARD_KEY });
    const read = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(read.body.job.state).toBe('ready');
    expect(calls).toHaveLength(1);

    // removed: back to the server's key
    const removed = await owner.delete('/api/admin/shein/keys/omkar');
    expect(removed.body.keys.omkar).toMatchObject({ source: 'server', hint: '••••6789' });
    expect(await ProviderKey.countDocuments()).toBe(0);
  });

  it('a new key forgets the old key\'s counter and failures', async () => {
    await SheinCache.create([
      { _id: 'quota', kind: 'unknown', status: 'ready', data: { limit: 200, remaining: 0 }, expiresAt: new Date(Date.now() + 60_000) },
      { _id: 'product:SA:123456', kind: 'product', status: 'failed', error: { status: 503, code: 'SHEIN_QUOTA', message: 'x' }, expiresAt: new Date(Date.now() + 60_000) },
    ]);
    await owner.patch('/api/admin/shein/keys/omkar').send({ apiKey: DASHBOARD_KEY });
    expect(await SheinCache.countDocuments()).toBe(0);
  });

  it('only the owner sets it, and only something that looks like a key', async () => {
    const team = await adminClient(['purchasing'], 'nour');
    expect((await team.patch('/api/admin/shein/keys/omkar').send({ apiKey: DASHBOARD_KEY })).status).toBe(403);
    expect((await team.delete('/api/admin/shein/keys/omkar')).status).toBe(403);
    const status = await team.get('/api/admin/shein');
    if (status.status === 200) expect(status.body.keys).toBeUndefined();
    expect((await owner.patch('/api/admin/shein/keys/someone-else').send({ apiKey: DASHBOARD_KEY })).status).toBe(422);

    expect((await owner.patch('/api/admin/shein/keys/omkar').send({ apiKey: 'short' })).status).toBe(422);
    expect((await owner.patch('/api/admin/shein/keys/omkar').send({ apiKey: 'ok_has spaces inside 0123456789' })).status).toBe(422);
    expect((await owner.patch('/api/admin/shein/keys/omkar').send({ apiKey: DASHBOARD_KEY, extra: 1 })).status).toBe(422);
    expect(await ProviderKey.countDocuments()).toBe(0);
  });
});

describe('«تسعير شي إن» — the fast provider (crawlora.net)', () => {
  let owner;
  beforeEach(async () => {
    owner = await adminClient(['owner'], 'salma', 'Salma Owner');
    await owner.patch('/api/admin/shein/keys/crawlora').send({ apiKey: CRAWLORA_KEY });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads products with it once its key is set: in riyals, every size in order, the Arabic name of the shared link', async () => {
    const status = await owner.get('/api/admin/shein');
    expect(status.body).toMatchObject({ connected: true, fast: true, bags: true, keys: { crawlora: { source: 'dashboard', hint: '••••4c0d' } } });

    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT }, fast: { 568352021: FAST_PRODUCT } });
    const res = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK, productOnly: true });
    expect(res.status).toBe(200);
    expect(res.body.job.state).toBe('ready');
    expect(calls).toEqual(['crawlora /api/v1/shein/products/detail?goods_id=568352021&country=SA']); // never omkar

    const product = res.body.job.result.product;
    expect(product).toMatchObject({
      goodsId: '568352021',
      name: 'Calvornis قميص رجالي رسمي & كاجوال',
      link: 'https://ar.shein.com/product-p-568352021.html',
      price: { sale: 54, retail: null },
      color: 'Black',
      inStock: true,
      stock: 100,
      measurements: [],
    });
    expect(product.sizes.map((size) => [size.label, size.price, size.inStock])).toEqual([
      ['XS', 56, true],
      ['S', 56, true],
      ['M', 56, true],
      ['L', 61, true],
      ['XL', 54, false],
      ['XXL', 57, true],
    ]);
    expect(product.images).toHaveLength(2);
    expect(product.colors.map((color) => color.image)).toEqual([
      'https://img.ltwebstatic.com/v4/j/pi/2026/07/30/b2/green.jpg',
      'https://img.ltwebstatic.com/v4/j/pi/2026/09/16/aa/black.jpg',
    ]);

    // another colour, by its id (no shared link: its English name)
    const other = { ...FAST_PRODUCT, goods_id: '543121121', goods_name: 'Manfinity Plaid Shirt' };
    fakeShein({ fast: { 543121121: other } });
    const colour = await owner.post('/api/admin/shein/products/543121121').send({});
    expect(colour.body.job.result.product).toMatchObject({ goodsId: '543121121', name: 'Manfinity Plaid Shirt', color: 'Army Green' });
  });

  it('refuses a price that is not in riyals, and says so when its key is refused', async () => {
    fakeShein({ pages: standardPages, fast: { 568352021: { ...FAST_PRODUCT, sale_price: '$14.38' } } });
    const wrong = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(wrong.body.job).toMatchObject({ state: 'failed', error: { code: 'SHEIN_WRONG_STORE' } });

    fakeShein({ fast: { 123456: () => json({ code: 401, msg: 'Authentication Failed', data: 'api key is not found' }, 401) } });
    const refused = await owner.post('/api/admin/shein/products/123456').send({});
    expect(refused.body.job).toMatchObject({ state: 'failed', error: { status: 503, code: 'SHEIN_KEY_INVALID' } });

    fakeShein({ fast: {} });
    const missing = await owner.post('/api/admin/shein/products/654321').send({});
    expect(missing.body.job).toMatchObject({ state: 'failed', error: { code: 'SHEIN_NOT_FOUND' } });
  });

  it('removed: products go back to omkar', async () => {
    await owner.delete('/api/admin/shein/keys/crawlora');
    const { calls } = fakeShein({ pages: standardPages, products: { 568352021: PRODUCT } });
    const res = await owner.post('/api/admin/shein/lookup').send({ link: PRODUCT_LINK });
    expect(res.body.job.state).toBe('ready');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/^\/products\/details/);
  });
});
