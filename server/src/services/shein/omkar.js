import { SHEIN_STORE, normalizeProductLink, sheinStoreName } from '@3allmoda/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ApiError } from '../../core/ApiError.js';
import { sheinKey } from './apiKey.js';

/**
 * The SHEIN data provider: the SHEIN scraper API of omkar.cloud (https://www.omkar.cloud/tools/shein-scraper).
 * Only this file knows it — to use another provider, write a file with the same two functions (fetchProduct,
 * fetchBag) returning the same shapes, and import it in ./index.js.
 *
 * Everything that comes back is copied field by field into our own shape: lengths are capped, links must be https
 * (product links must be SHEIN's), and every price must be in riyals — a price in any other currency is refused,
 * never converted. Nothing about the person who shared a bag is kept.
 */

/**
 * SHEIN is read live: the first time ~50 s for a product, ~150 s for a bag (measured 2026-12-14). A call given up
 * early may still be billed, so it is given all the time it needs (the reading runs in the background: ./index.js).
 */
const TIMEOUT_MS = 170_000;
const MAX_IMAGES = 12;
const MAX_ITEMS = 200;

/* ───────────── calling the API ───────────── */

const errorOf = (status, message, code) => new ApiError(status, message, undefined, code);

const notConnected = () =>
  errorOf(503, 'خدمة قراءة لينكات شي إن لسه مش متوصلة — المالك يحط مفتاح omkar.cloud من صفحة «تسعير شي إن»', 'SHEIN_NOT_CONFIGURED');
const upstream = (message = 'شي إن مش بترد دلوقتي — جرب تاني كمان شوية') => errorOf(502, message, 'SHEIN_UNAVAILABLE');

/** The plan's calls this month, from the headers of every answer: { limit, remaining, resetsAt } */
function readQuota(headers) {
  if (!headers.has('x-ratelimit-requests-limit') || !headers.has('x-ratelimit-requests-remaining')) return null;
  const limit = Number(headers.get('x-ratelimit-requests-limit'));
  const remaining = Number(headers.get('x-ratelimit-requests-remaining'));
  if (!Number.isFinite(limit) || !Number.isFinite(remaining)) return null;
  const reset = Number(headers.get('x-ratelimit-requests-reset'));
  const resetsAt = Number.isFinite(reset) && reset > 0 ? new Date(reset > 1e12 ? reset : reset * 1000) : null;
  return { limit, remaining: Math.max(0, remaining), resetsAt: resetsAt && !Number.isNaN(resetsAt.getTime()) ? resetsAt.toISOString() : null };
}

/** The provider's refusal → a message the team understands (the provider's own text only goes to the logs). */
function providerError(status, body, path) {
  const code = typeof body?.code === 'string' ? body.code : null;
  const said = String(body?.message ?? body?.error ?? '').slice(0, 300);
  logger.warn({ status, code, message: said, path }, 'SHEIN provider refused');

  if (code === 'missing_api_key' || code === 'invalid_api_key') {
    return errorOf(503, 'مفتاح خدمة شي إن غلط — انسخه تاني من omkar.cloud وحطه من صفحة «تسعير شي إن»', 'SHEIN_KEY_INVALID');
  }
  if (code === 'quota_exceeded') {
    const renews = body?.renews_at ? ` — بيتجدد ${new Date(body.renews_at).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' })}` : '';
    return errorOf(503, `خلص رصيد الشهر في خدمة شي إن${renews}. ترقية الباقة من omkar.cloud`, 'SHEIN_QUOTA');
  }
  if (code === 'rate_limited') return errorOf(429, 'طلبات كتير ورا بعض — استنى ثانية وجرب تاني', 'SHEIN_BUSY');
  if (status === 402 || code === 'account_suspended' || code === 'access_denied') {
    return errorOf(503, 'اشتراك خدمة شي إن واقف أو محتاج تفعيل — ادخل على omkar.cloud وشوف الباقة', 'SHEIN_PLAN');
  }
  // the gateway's "no such address" (a product SHEIN doesn't have is also a 404, from the scraper itself)
  if (code === 'unknown_api' || (code === 'not_found' && /path|route|endpoint/i.test(said))) {
    return upstream('عنوان خدمة شي إن (SHEIN_API_URL) غلط في إعدادات السيرفر');
  }
  if (status >= 500 || !status) return upstream();
  // the scraper's own refusal: a link that is not a product / a bag, a product SHEIN doesn't sell any more…
  return errorOf(422, 'مش لاقيين المنتج ده في شي إن السعودية — اتأكد إن اللينك شغال ومن شي إن السعودية', 'SHEIN_NOT_FOUND');
}

/** → { body, quota } — quota: the plan's counters this answer carried (null if none). */
async function call(path, params) {
  const { key } = await sheinKey();
  if (!key) throw notConnected();

  const url = new URL(`${env.SHEIN_API_URL.replace(/\/+$/, '')}${path}`);
  for (const [key, value] of Object.entries(params)) if (value != null && value !== '') url.searchParams.set(key, value);

  let response;
  try {
    response = await fetch(url, {
      headers: { 'API-Key': key, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    logger.warn({ err: err.message, path }, 'SHEIN provider unreachable');
    throw upstream(err.name === 'TimeoutError' ? 'شي إن أخدت وقت طويل في الرد — جرب تاني' : undefined);
  }

  const quota = readQuota(response.headers);
  const body = await response.json().catch(() => null);
  if (response.ok && body && typeof body === 'object') return { body, quota };
  throw Object.assign(providerError(response.ok ? 502 : response.status, body, path), { quota });
}

/* ───────────── into our own shape ───────────── */

const list = (value) => (Array.isArray(value) ? value : []);
const text = (value, max) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, max) : '');
const count = (value) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? Math.max(0, Math.round(Number(value))) : null);

const httpsUrl = (value) => {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

/**
 * A SHEIN product address without its long title (the Arabic name, percent-encoded, makes it hundreds of characters
 * in a WhatsApp message): SHEIN finds a product by "-p-<goods_id>" alone — its own bag answers use that form.
 */
function productLink(link, goodsId) {
  const href = normalizeProductLink(link);
  if (!href || !goodsId) return href ?? null;
  const url = new URL(href);
  return /-p-\d+(?:[-.]|$)/.test(url.pathname) ? `${url.origin}/product-p-${goodsId}.html` : href;
}

const wrongCurrency = (currency) =>
  new ApiError(422, `الأسعار جاية بعملة ${text(currency, 5)} مش بالريال — لازم اللينك يكون من ${SHEIN_STORE.label}`, undefined, 'SHEIN_WRONG_STORE');

/** A price → riyals (2 decimals); null when SHEIN gave none. Any other currency stops everything. */
function riyals(price) {
  if (price == null || typeof price !== 'object') return null;
  const currency = String(price.currency ?? '').toUpperCase();
  if (currency && currency !== SHEIN_STORE.currency) throw wrongCurrency(currency);
  const amount = Number(price.amount);
  return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) / 100 : null;
}

const percent = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 100 ? Math.round(n) : null;
};

function priceOf(pricing) {
  const sale = riyals(pricing?.sale_price);
  const retail = riyals(pricing?.retail_price);
  return { sale: sale ?? retail, retail: retail && sale && retail > sale ? retail : null, discountPercent: percent(pricing?.discount_percent) };
}

/** Sizes in a size chart's order, when SHEIN gives them in any order (XXL, XS, XL, L…). */
const SIZE_CHART = ['XXXS', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '0XL', '1XL', '2XL', '3XL', '4XL', '5XL', '6XL'];

function sortSizes(sizes, options) {
  // SHEIN's own list of the size option (the option that is not the main one — the colour — and holds these sizes)
  const labels = new Set(sizes.map((size) => size.label));
  const option = list(options).find((entry) => !entry?.is_main && list(entry?.values).some((value) => labels.has(text(value?.value, 40))));
  const order = option ? list(option.values).map((value) => text(value?.value, 40)) : [];
  const rank = (label) => {
    const index = order.indexOf(label);
    if (index !== -1) return index;
    const chart = SIZE_CHART.indexOf(label.toUpperCase());
    return chart !== -1 ? 1000 + chart : 2000;
  };
  return [...sizes].sort((a, b) => rank(a.label) - rank(b.label));
}

/**
 * SHEIN's size chart: each size with its measurements as SHEIN writes them — [{ size: 'M', values: [{ name: 'قياس
 * الصدر', value: '116 cm' }, …] }]. The names change with the kind of product (a shirt, shoes…), so all are kept.
 */
function measurementsOf(sizeGuide) {
  return list(sizeGuide?.measurements)
    .slice(0, 60)
    .map((row) => ({
      size: text(row?.attr_value_name, 40),
      values: Object.entries(row && typeof row === 'object' ? row : {})
        .filter(([name]) => !name.startsWith('attr_'))
        .map(([name, value]) => ({ name: text(name, 40), value: text(value, 40) }))
        .filter((entry) => entry.name && entry.value)
        .slice(0, 15),
    }))
    .filter((row) => row.size && row.values.length);
}

/** What SHEIN says about the product: material, fit, care… — [{ name, value }]. */
const detailsOf = (attributes) =>
  list(attributes)
    .slice(0, 30)
    .map((entry) => ({ name: text(entry?.name, 60), value: text(entry?.value, 200) }))
    .filter((entry) => entry.name && entry.value);

/** One product with all of its sizes (the store's colours are other products). */
export function toProduct(body) {
  const goodsId = text(body?.goods_id, 20);
  if (!goodsId) throw errorOf(422, 'مش لاقيين المنتج ده في شي إن السعودية — اتأكد من اللينك', 'SHEIN_NOT_FOUND');

  const colors = list(body.colors)
    .slice(0, 40)
    .map((color) => ({ goodsId: text(color?.goods_id, 20), name: text(color?.name, 60), image: httpsUrl(color?.image) }))
    .filter((color) => color.goodsId);

  const sizes = list(body.sizes)
    .slice(0, 60)
    .map((size) => {
      const stock = count(size?.stock);
      return {
        key: text(size?.sku_code, 60) || text(size?.size, 40),
        label: text(size?.size, 40),
        inStock: size?.in_stock !== false && stock !== 0,
        stock,
        price: riyals(size?.price),
      };
    })
    .filter((size) => size.label && size.key);
  const orderedSizes = sortSizes(sizes, body.options);

  const images = [...new Set(list(body.images).map(httpsUrl).filter(Boolean))].slice(0, MAX_IMAGES);

  return {
    goodsId,
    sku: text(body.sku, 60) || null,
    name: text(body.name, 300) || 'منتج من شي إن',
    link: productLink(body.link, goodsId),
    images,
    price: priceOf(body.pricing),
    inStock: body.in_stock !== false && count(body.stock) !== 0,
    stock: count(body.stock),
    color: colors.find((color) => color.goodsId === goodsId)?.name || null,
    colors,
    sizes: orderedSizes,
    sizeGuide: httpsUrl(body.size_guide?.size_guide_link),
    measurements: measurementsOf(body.size_guide),
    details: detailsOf(body.attributes),
    store: text(body.store?.name, 80) || null,
    category: text(body.category?.name, 80) || null,
    rating: Number.isFinite(Number(body.rating)) && Number(body.rating) > 0 ? Math.round(Number(body.rating) * 10) / 10 : null,
    reviews: count(body.reviews_count),
  };
}

const AVAILABILITY = new Set(['available', 'out_of_stock', 'unavailable']);

/** A shared bag: each item as the customer picked it (SHEIN's share has no quantities). */
export function toBag(body) {
  const country = String(body?.locale?.country ?? body?.share?.country ?? '').toUpperCase();
  if (country && country !== SHEIN_STORE.country) {
    throw new ApiError(
      422,
      `السلة دي من شي إن ${sheinStoreName(country)} — لازم تكون من ${SHEIN_STORE.label}، عشان الأسعار تبقى بالريال`,
      undefined,
      'SHEIN_WRONG_STORE',
    );
  }

  const items = list(body?.items)
    .slice(0, MAX_ITEMS)
    .map((item, index) => {
      const options = list(item?.options).map((option) => text(option, 60)).filter(Boolean).slice(0, 6);
      const selected = text(item?.selected_options, 120);
      const availability = AVAILABILITY.has(item?.availability) ? item.availability : item?.in_stock === false ? 'out_of_stock' : 'available';
      const goodsId = text(item?.goods_id, 20) || null;
      return {
        key: `${text(item?.sku_code, 60) || goodsId || 'item'}-${index}`,
        goodsId,
        sku: text(item?.sku, 60) || null,
        name: text(item?.name, 300) || 'منتج من شي إن',
        link: productLink(item?.link, goodsId),
        image: httpsUrl(item?.image),
        options: options.length ? options : selected ? [selected] : [],
        availability,
        stock: count(item?.stock),
        price: priceOf(item?.pricing),
        otherOptions: Boolean(item?.other_options_available),
      };
    });

  return { items }; // nothing of the share itself: its title names who shared it ("…بواسطة a**")
}

/* ───────────── the two calls ───────────── */

const STORE_PARAMS = { country: SHEIN_STORE.country.toLowerCase(), currency: SHEIN_STORE.currency, language: 'ar' };

/**
 * `product`: a goods_id, or the link itself when we couldn't read it. Always the Saudi store, in riyals.
 * → { product, quota }
 */
export async function fetchProduct(product) {
  const { body, quota } = await call('/products/details', { product, ...STORE_PARAMS });
  return { product: toProduct(body), quota };
}

/** A bag shared from the SHEIN app (the sharer's store — must be the Saudi one). → { bag, quota } */
export async function fetchBag(link) {
  const { body, quota } = await call('/cart/products', { link, currency: SHEIN_STORE.currency, language: 'ar' });
  return { bag: toBag(body), quota };
}
