import { SHEIN_STORE } from '@3allmoda/shared';
import { logger } from '../../config/logger.js';
import { providerKey } from './apiKey.js';
import { count, errorOf, httpsUrl, list, sortByOrder, text, wrongCurrency } from './values.js';

/**
 * The SHEIN data provider: crawlora.net (https://crawlora.net/docs/shein) — one product by its goods_id, from the
 * Saudi store, in seconds (measured 2026-12-14: 3–26 s). Products only (no shared bags), names in English only (the
 * Arabic name comes from the shared link: ./index.js), no size chart in centimetres.
 * Each answered call costs 10 credits of the plan; a refused one costs nothing.
 */
const API = 'https://api.crawlora.net/api/v1/shein/products/detail';
/** A call given up early may still be billed: it is given the time it needs (the reading runs in the background). */
const TIMEOUT_MS = 90_000;
const MAX_IMAGES = 12;

const upstream = (message = 'شي إن مش بترد دلوقتي — جرب تاني كمان شوية') => errorOf(502, message, 'SHEIN_UNAVAILABLE');
const notConnected = () =>
  errorOf(503, 'خدمة قراءة لينكات شي إن لسه مش متوصلة — المالك يحط مفتاح Crawlora من صفحة «تسعير شي إن»', 'SHEIN_NOT_CONFIGURED');
const notFound = () => errorOf(422, 'مش لاقيين المنتج ده في شي إن السعودية — اتأكد إن اللينك شغال ومن شي إن السعودية', 'SHEIN_NOT_FOUND');

/** The provider's refusal → a message the team understands (its own text only goes to the logs). */
function providerError(status, body) {
  const said = text(body?.msg, 200);
  const detail = text(typeof body?.data === 'string' ? body.data : '', 200);
  logger.warn({ status, message: said, detail }, 'SHEIN fast provider refused');

  if (status === 401 || status === 403) {
    return errorOf(503, 'مفتاح Crawlora غلط أو اتلغى — انسخه تاني من crawlora.net وحطه من صفحة «تسعير شي إن»', 'SHEIN_KEY_INVALID');
  }
  if (status === 402 || /credit|quota|limit exceeded|insufficient/i.test(`${said} ${detail}`)) {
    return errorOf(503, 'خلص رصيد Crawlora الشهر ده — ترقية الباقة من crawlora.net', 'SHEIN_QUOTA');
  }
  if (status === 429) return errorOf(429, 'طلبات كتير ورا بعض — استنى ثانية وجرب تاني', 'SHEIN_BUSY');
  if (status === 404 || status === 400 || status === 422) return notFound();
  return upstream();
}

async function call(goodsId) {
  const { key } = await providerKey('crawlora');
  if (!key) throw notConnected();
  const url = new URL(API);
  url.searchParams.set('goods_id', goodsId);
  url.searchParams.set('country', SHEIN_STORE.country);

  let response;
  try {
    response = await fetch(url, { headers: { 'x-api-key': key, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    logger.warn({ err: err.message }, 'SHEIN fast provider unreachable');
    throw upstream(err.name === 'TimeoutError' ? 'شي إن أخدت وقت طويل في الرد — جرب تاني' : undefined);
  }
  const body = await response.json().catch(() => null);
  if (response.ok && body?.data && typeof body.data === 'object') return body.data;
  throw providerError(response.ok ? 502 : response.status, body);
}

/**
 * "SR54.00" → 54 (riyals). The Saudi store writes its prices "SR…"; any other currency stops everything — a price is
 * never converted. null when there is no price.
 */
export function riyalsOf(value) {
  const written = text(value, 30);
  if (!written) return null;
  const match = /^(SR|SAR|ر\.?س\.?)\s*([\d,]+(?:\.\d+)?)$/i.exec(written.replace(/\s+/g, ' '));
  if (!match) throw wrongCurrency(written.replace(/[\d.,\s]+/g, '') || written);
  const amount = Number(match[2].replace(/,/g, ''));
  return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) / 100 : null;
}

/** SHEIN's image server answers on https too (some of its links come as http). */
const imageUrl = (value) => httpsUrl(typeof value === 'string' && /^http:\/\/[a-z0-9.-]*ltwebstatic\.com\//i.test(value) ? `https${value.slice(4)}` : value);

/** Crawlora's product → our product: { goodsId, name, link, images, price, sizes, colors, … } (riyals). */
export function toProduct(body) {
  const goodsId = text(body?.goods_id, 20);
  if (!/^\d+$/.test(goodsId)) throw notFound();

  const order = list(body.sizes).map((size) => text(size?.attr_value_name, 40)).filter(Boolean);
  const sizes = list(body.skus)
    .slice(0, 60)
    .map((sku) => {
      const stock = count(sku?.stock);
      return { key: text(sku?.sku_code, 60) || text(sku?.sku_sale_attr, 40), label: text(sku?.sku_sale_attr, 40), inStock: stock !== 0, stock, price: riyalsOf(sku?.sale_price) };
    })
    .filter((size) => size.label && size.key);

  const colors = list(body.color_variants)
    .slice(0, 40)
    .map((color) => ({ goodsId: text(color?.goods_id, 20), name: text(color?.color_name, 60), image: imageUrl(color?.color_image) }))
    .filter((color) => /^\d+$/.test(color.goodsId));

  const sale = riyalsOf(body.sale_price);
  const retail = riyalsOf(body.retail_price);
  const stocks = sizes.map((size) => size.stock).filter((stock) => stock != null);
  const stock = stocks.length ? stocks.reduce((sum, n) => sum + n, 0) : null;

  return {
    goodsId,
    sku: text(body.goods_sn, 60) || null,
    name: text(body.goods_name, 300) || 'منتج من شي إن',
    link: `https://ar.shein.com/product-p-${goodsId}.html`,
    images: [...new Set(list(body.images).map(imageUrl).filter(Boolean))].slice(0, MAX_IMAGES),
    price: { sale: sale ?? retail, retail: retail && sale && retail > sale ? retail : null, discountPercent: null },
    inStock: sizes.length ? sizes.some((size) => size.inStock) : stock !== 0,
    stock,
    color: colors.find((color) => color.goodsId === goodsId)?.name || null,
    colors,
    sizes: sortByOrder(sizes, order),
    sizeGuide: null,
    measurements: [],
    details: [],
    store: null,
    category: text(body.category_name, 80) || null,
    rating: null,
    reviews: null,
  };
}

/** One product by its goods_id. → { product, quota: null } (the plan's credits are not in the answer). */
export async function fetchProduct(goodsId) {
  return { product: toProduct(await call(goodsId)), quota: null };
}
