import { describeSheinLink, sanitizeText } from '@3allmoda/shared';
import { logger } from '../../config/logger.js';

/**
 * What a SHEIN link points to, before any paid call:
 *   { kind: 'product', goodsId, country?, preview?, link } · { kind: 'bag', shareId, country?, link } · { kind: 'unknown', link }
 *
 * Links shared from the SHEIN app (onelink.shein.com/64/6b8q…) say nothing by themselves: their small page carries
 * the app link (goods_id, or the bag's group_id) and the store the link was shared from (localcountry=SA). Reading
 * that page is free and tells a product from a bag and a Saudi link from any other. It also carries the product's
 * preview for chats (og:title, og:image): its name and main photo, shown at once while SHEIN is read (a minute the
 * first time). If SHEIN ever changes the page, the link is simply sent as it is ('unknown').
 */

const ONELINK_HOST = 'onelink.shein.com';
const ONELINK_PATH = /^\/\d{1,4}\/[a-z0-9]{6,40}$/i;
const PAGE_TIMEOUT_MS = 8_000;
const MAX_PAGE_BYTES = 200_000; // the page is ~3.5 KB
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const NUMERIC_ID = /^\d{4,20}$/;
const COUNTRY = /^[A-Z]{2}$/;

const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
function decodeEntities(value) {
  return value.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (entity, name) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? entity;
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

/** SHEIN's photos are served from its own image host — a preview photo from anywhere else is dropped. */
const SHEIN_IMAGE_HOST = /(?:^|\.)ltwebstatic\.com$/i;
const PREVIEW_NAME_MAX = 300;

const toCountry = (value) => {
  const code = String(value ?? '').trim().toUpperCase();
  return COUNTRY.test(code) ? code : null;
};

/** The hidden inputs of the share page: { url, deeplink, onelink } */
function readInputs(html) {
  const inputs = {};
  for (const [tag] of html.matchAll(/<input\b[^>]*>/gi)) {
    const id = tag.match(/\bid\s*=\s*"([^"]*)"/i)?.[1];
    const value = tag.match(/\bvalue\s*=\s*"([^"]*)"/i)?.[1];
    if (id && value !== undefined) inputs[id] = decodeEntities(value);
  }
  return inputs;
}

/** The page's preview for chats: { name, image } (null when it has neither). */
function readPreview(html) {
  const meta = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = tag.match(/\b(?:property|name)\s*=\s*"([^"]*)"/i)?.[1]?.toLowerCase();
    const content = tag.match(/\bcontent\s*=\s*"([^"]*)"/i)?.[1];
    if (key && content !== undefined && !(key in meta)) meta[key] = decodeEntities(content);
  }

  const name = sanitizeText(meta['og:title'] ?? meta['twitter:title']).replace(/\s+/g, ' ').slice(0, PREVIEW_NAME_MAX);
  let image = null;
  try {
    const url = new URL(meta['og:image'] ?? meta['twitter:image']);
    if (url.protocol === 'https:' && !url.username && !url.password && SHEIN_IMAGE_HOST.test(url.hostname)) image = url.href;
  } catch {
    /* no photo, or not a link */
  }
  return name || image ? { name: name || null, image } : null;
}

/**
 * The share page → what it points to. Exported for the tests (the page's markup, not the network).
 *   sheinlink://applink/goods?data={"goods_id":"568352021",…}                            → a product
 *   sheinlink://applink/share_receiver?data={"group_id":"…","cart_share":"1","local_country":"SA"} → a bag
 */
export function parseSharePage(html) {
  const inputs = readInputs(String(html ?? ''));
  let country = null;
  try {
    country = toCountry(new URL(inputs.url).searchParams.get('localcountry'));
  } catch {
    /* no page link */
  }

  let deeplink;
  let data;
  try {
    deeplink = new URL(inputs.deeplink);
    data = JSON.parse(deeplink.searchParams.get('data') ?? '{}') ?? {};
  } catch {
    return { kind: 'unknown', country };
  }

  country = toCountry(data.local_country) ?? country;
  const action = deeplink.pathname.replace(/^\/+/, '').toLowerCase();
  const goodsId = String(data.goods_id ?? '');
  if (action === 'goods' && NUMERIC_ID.test(goodsId)) return { kind: 'product', goodsId, country, preview: readPreview(String(html)) };
  if (String(data.cart_share) === '1' || (action === 'share_receiver' && data.group_id)) {
    return { kind: 'bag', shareId: String(data.group_id ?? '').slice(0, 300) || null, country };
  }
  return { kind: 'unknown', country };
}

/** The body as text, never more than `maxBytes` (a page that is not the share page is not read to the end). */
async function readText(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
    if (size >= maxBytes) {
      await reader.cancel().catch(() => {});
      break;
    }
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** Only https://onelink.shein.com/<n>/<code> is ever fetched (never a redirect, never another host). */
async function readOnelink(url) {
  try {
    const response = await fetch(`https://${ONELINK_HOST}${url.pathname}${url.search}`, {
      redirect: 'manual',
      headers: { 'User-Agent': MOBILE_UA, Accept: 'text/html' },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
    return await readText(response, MAX_PAGE_BYTES);
  } catch (err) {
    logger.warn({ err: err.message }, 'SHEIN share page unreachable');
    return null;
  }
}

/** A link already cleaned by normalizeProductLink → what it points to (see the top of this file). */
export async function inspectSheinLink(link) {
  const url = new URL(link);

  if (url.hostname.toLowerCase() === ONELINK_HOST && ONELINK_PATH.test(url.pathname)) {
    const html = await readOnelink(url);
    const target = html ? parseSharePage(html) : { kind: 'unknown', country: null };
    // the share code is the link's identity (the same link → the same saved answer)
    return { ...target, link, shareId: target.kind === 'bag' ? url.pathname.slice(1) : undefined };
  }

  // a share page link that already went through SHEIN's redirect: …/appjump?onelink=64/6b8q…&localcountry=SA
  const country = toCountry(url.searchParams.get('localcountry') ?? url.searchParams.get('local_country'));
  const described = describeSheinLink(link);
  if (described.kind === 'product') return { kind: 'product', goodsId: described.goodsId, country, link };
  if (described.kind === 'bag' || /cart|share_receiver/i.test(url.pathname)) {
    return { kind: 'bag', shareId: url.searchParams.get('group_id')?.slice(0, 300) || null, country, link };
  }
  return { kind: 'unknown', country, link };
}
