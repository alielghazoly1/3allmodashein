import { SHEIN_MAX_QTY } from '@3allmoda/shared';

/**
 * «طلبك» — what a customer picked, kept on this device: they go back and forth to the SHEIN app to copy each link,
 * and a phone often reloads the page meanwhile. Kept 3 days after the last change (SHEIN's prices move), never
 * trusted blindly (the device's storage can hold anything).
 */
const VERSION = 1;
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;
const keyOf = (owner) => `3m-shein-picks:${owner}`;

/** Most products in one order. */
export const MAX_PICKS = 30;

/** One line per product and size: the same again only adds to its quantity. */
export const pickId = (goodsId, size) => `${goodsId}:${size?.key ?? ''}`;

const SHEIN_PAGE = /^https:\/\/([a-z0-9-]+\.)*shein\.com\//i;
const SHEIN_PHOTO = /^https:\/\/([a-z0-9-]+\.)*ltwebstatic\.com\//i;

const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return null; // private mode / blocked storage: the order lives in this tab only
  }
};

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const address = (value, pattern) => (typeof value === 'string' && value.length <= 2000 && pattern.test(value) ? value : null);

/** A saved line, if it still looks right. */
function savedPick(pick) {
  const goodsId = text(pick?.goodsId, 20);
  const qty = Number(pick?.qty);
  const sar = pick?.sar == null ? null : Number(pick.sar);
  if (!/^\d{4,20}$/.test(goodsId) || !Number.isInteger(qty) || qty < 1) return null;
  if (sar != null && !(Number.isFinite(sar) && sar >= 0 && sar < 1_000_000)) return null;

  const sizeKey = text(pick.size?.key, 60);
  const sizeLabel = text(pick.size?.label, 40);
  const size = sizeKey && sizeLabel ? { key: sizeKey, label: sizeLabel } : null;
  const maxQty = Math.min(SHEIN_MAX_QTY, Math.max(1, Math.floor(Number(pick.maxQty)) || SHEIN_MAX_QTY));
  return {
    id: pickId(goodsId, size),
    goodsId,
    name: text(pick.name, 300) || 'منتج من شي إن',
    color: text(pick.color, 60) || null,
    size,
    qty: Math.min(qty, maxQty),
    maxQty,
    sar,
    image: address(pick.image, SHEIN_PHOTO),
    link: address(pick.link, SHEIN_PAGE),
  };
}

/** The order saved for `owner` (the signed-in account), or [] → [{ id, goodsId, name, color, size, qty, maxQty, sar, image, link }] */
export function loadPicks(owner) {
  const store = storage();
  if (!store || !owner) return [];
  try {
    const saved = JSON.parse(store.getItem(keyOf(owner)) ?? 'null');
    if (saved?.v !== VERSION || !(Date.now() - saved.savedAt < KEEP_MS) || !Array.isArray(saved.picks)) {
      store.removeItem(keyOf(owner));
      return [];
    }
    const seen = new Set();
    return saved.picks
      .map(savedPick)
      .filter((pick) => pick && !seen.has(pick.id) && seen.add(pick.id))
      .slice(0, MAX_PICKS);
  } catch {
    return [];
  }
}

/** Saves the order (or forgets it once empty). */
export function savePicks(owner, picks) {
  const store = storage();
  if (!store || !owner) return;
  try {
    if (!picks.length) store.removeItem(keyOf(owner));
    else store.setItem(keyOf(owner), JSON.stringify({ v: VERSION, savedAt: Date.now(), picks }));
  } catch {
    // storage full or blocked — the order still lives in this tab
  }
}
