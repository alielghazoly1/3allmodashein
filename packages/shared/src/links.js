/**
 * Product / bag links.
 * Only real SHEIN addresses are accepted — shein.com and all of its sub-domains
 * (ar.shein.com, m.shein.com, onelink.shein.com, api-shein.shein.com …) plus the
 * regional SHEIN domains (shein.co.uk, shein.com.mx, shein.se …).
 * Anything else (javascript:, data:, look-alike domains, credentials in the URL,
 * HTML characters…) is rejected before it can reach the database.
 */

const SHEIN_HOST = /^(?:[a-z0-9-]+\.)*shein\.(?:com|(?:co\.|com\.)?[a-z]{2})$/;
const UNSAFE_CHARS = /[\s<>"'`\\{}|^\p{Cc}\p{Cf}]/u; // spaces, HTML/quote chars, control & invisible chars
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

export const MAX_LINK_LENGTH = 2048;

export function isAllowedLinkHost(hostname) {
  return SHEIN_HOST.test(String(hostname ?? '').toLowerCase());
}

/** Returns a clean https URL, or null when the link is not an acceptable SHEIN link. */
export function normalizeProductLink(value) {
  let raw = String(value ?? '').trim();
  if (!raw || raw.length > MAX_LINK_LENGTH || UNSAFE_CHARS.test(raw)) return null;
  if (!HAS_SCHEME.test(raw)) raw = `https://${raw}`;

  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;
  if (!isAllowedLinkHost(url.hostname)) return null;

  url.protocol = 'https:';
  return url.href;
}

export const isValidProductLink = (value) => normalizeProductLink(value) !== null;

/** Pulls every URL out of a pasted text (e.g. the share message copied from the SHEIN app). */
export function extractLinks(text) {
  return String(text ?? '').match(/https?:\/\/[^\s<>"'`]+/gi) ?? [];
}

/** ar.shein.com/... → "ar.shein.com" (for compact display). */
export function linkHost(value) {
  try {
    return new URL(value).hostname;
  } catch {
    return '';
  }
}

const PRODUCT_PATH = /\/([^/]*?)-p-(\d{4,})(?=[-./]|$)/i; // /Floral-Dress-p-12345678.html, …-p-123-cat-45.html
const GOODS_ID_PARAMS = ['goods_id', 'goodsId', 'goods_ids'];
const NUMERIC_ID = /^\d{4,}$/;

/**
 * What a SHEIN link points to (for display only — never trusted for anything else):
 *   product page        → { kind: 'product', goodsId: '12345678', title: 'Floral Dress', host }
 *   shared bag / cart   → { kind: 'bag', … }
 *   short / share links → { kind: 'link', … }  (could be a product or a bag — open it to see)
 */
export function describeSheinLink(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return { kind: 'link', goodsId: null, title: null, host: '' };
  }

  let path = url.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    /* keep the raw path */
  }

  const match = path.match(PRODUCT_PATH);
  let goodsId = match?.[2] ?? null;
  const title = match?.[1] ? match[1].replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || null : null;

  if (!goodsId) goodsId = GOODS_ID_PARAMS.map((key) => url.searchParams.get(key)).find((id) => NUMERIC_ID.test(id ?? '')) ?? null;
  if (!goodsId && /goods|product|detail/i.test(url.searchParams.get('share_type') ?? '')) {
    const id = url.searchParams.get('id');
    if (NUMERIC_ID.test(id ?? '')) goodsId = id;
  }

  const kind = goodsId ? 'product' : /cart|bag/i.test(`${url.pathname}${url.search}`) ? 'bag' : 'link';
  return { kind, goodsId, title, host: url.hostname };
}
