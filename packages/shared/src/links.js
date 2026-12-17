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

/* ───────────── links inside a text the customer wrote ───────────── */

// What a web address is made of (RFC 3986): it ends at a space, a quote, an emoji or Arabic written right after it.
const URL_CHARS = "A-Za-z0-9\\-._~:/?#[\\]@!$&()*+,;=%";
/**
 * A full address (https://…), or a SHEIN one typed without https (ar.shein.com/…, never a bare "shein.com").
 * No look-behind (older iPhones can't run it): the character before a bare address is captured instead.
 */
const LINK_IN_TEXT = new RegExp(
  `(https?://[${URL_CHARS}]+)|(^|[^A-Za-z0-9.@/_-])((?:[a-z0-9-]+\\.)*shein\\.(?:com|(?:co\\.|com\\.)?[a-z]{2})/[${URL_CHARS}]*)`,
  'gi',
);

const count = (text, char) => text.split(char).length - 1;

/** "…/abc." at the end of a sentence, "(…/abc)" around it: that punctuation is not part of the link. */
function trimLink(raw) {
  let link = raw;
  for (;;) {
    const last = link.at(-1);
    if (/[.,;:!?*']/.test(last)) link = link.slice(0, -1);
    else if (last === ')' && count(link, '(') < count(link, ')')) link = link.slice(0, -1);
    else if (last === ']' && count(link, '[') < count(link, ']')) link = link.slice(0, -1);
    else return link;
  }
}

/** Where the links are in a text: [{ start, end, raw }] (raw = the link exactly as written). */
function scanLinks(text) {
  const found = [];
  for (const match of String(text ?? '').matchAll(LINK_IN_TEXT)) {
    const prefix = match[1] ? '' : match[2];
    const raw = trimLink(match[1] ?? match[3]);
    if (!/[/.][^/.]/.test(raw.replace(/^https?:\/\//i, ''))) continue; // "https://" alone, or nothing after the host
    const start = match.index + prefix.length;
    found.push({ start, end: start + raw.length, raw });
  }
  return found;
}

/** Pulls every link out of a text (e.g. the share message copied from the SHEIN app), as written. */
export function extractLinks(text) {
  return scanLinks(text).map((link) => link.raw);
}

/** The words of a text, without its links (what is left when only the links changed is the same). */
export function textWithoutLinks(text) {
  const value = String(text ?? '');
  let rest = '';
  let from = 0;
  for (const { start, end } of scanLinks(value)) {
    rest += value.slice(from, start);
    from = end;
  }
  return (rest + value.slice(from))
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * The SHEIN link in what was pasted: a link alone, or the message around it (the SHEIN app shares
 * «لقيت المنتج ده على SHEIN … https://onelink.shein.com/…», a customer adds a few words) — cleaned, or null.
 */
export function firstSheinLink(text) {
  const direct = normalizeProductLink(text);
  if (direct) return direct;
  // a share message is words + a link: HTML / code characters around a link are never cleaned into one
  if (/[<>"`\\{}]/.test(String(text ?? ''))) return null;
  for (const raw of extractLinks(text)) {
    const link = normalizeProductLink(raw);
    if (link) return link;
  }
  return null;
}

/**
 * The links of what a customer wrote with an order:
 *   shein — the SHEIN links, cleaned (https) and each once: what the team opens, splits and buys
 *   other — any other address, as written (never opened from the dashboard)
 */
export function findOrderLinks(text) {
  const shein = new Set();
  const other = new Set();
  for (const { raw } of scanLinks(text)) {
    const link = normalizeProductLink(raw);
    if (link) shein.add(link);
    else other.add(raw);
  }
  return { shein: [...shein], other: [...other] };
}

/**
 * A text cut around its links, to show it with the SHEIN links clickable:
 *   [{ text: 'شوفي ده ' }, { text: 'https://ar.shein.com/…', href: 'https://ar.shein.com/…' }, { text: 'https://evil.com', href: null }]
 * href is null for anything that is not a SHEIN link: it stays plain text, nobody is sent there by a click.
 */
export function splitTextByLinks(text) {
  const value = String(text ?? '');
  const parts = [];
  let cursor = 0;
  for (const { start, end, raw } of scanLinks(value)) {
    if (start > cursor) parts.push({ text: value.slice(cursor, start) });
    parts.push({ text: raw, href: normalizeProductLink(raw) });
    cursor = end;
  }
  if (cursor < value.length) parts.push({ text: value.slice(cursor) });
  return parts;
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

/**
 * Two links of the same SHEIN product — by its goods id when both have one (links copied from the app or a bag carry
 * different query strings), else the same normalized link.
 */
export function sameSheinProduct(a, b) {
  const linkA = firstSheinLink(a);
  const linkB = firstSheinLink(b);
  if (!linkA || !linkB) return false;
  const idA = describeSheinLink(linkA).goodsId;
  const idB = describeSheinLink(linkB).goodsId;
  return idA && idB ? idA === idB : linkA === linkB;
}
