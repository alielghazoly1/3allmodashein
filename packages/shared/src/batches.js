import { toLatinDigits } from './phone.js';

/**
 * GSH — one big order placed on SHEIN for several customers' orders. The team picks paid orders, buys them on SHEIN
 * as one order and saves its number (SHEIN order numbers start with «GSH») on the group: the orders then follow it as
 * one bag — the tracking number from the forwarder, its way here by land or by sea, its arrival at the warehouse.
 *
 *   ordered ──(tracking number)──► in_transit ──(reached Saudi Arabia)──► in_saudi ──(reached our warehouse)──► arrived
 *
 * Each step needs the one before it. SHEIN sometimes splits one purchase into several order numbers: a GSH keeps
 * them all, each with what it cost in riyals and the gift card it was paid with (`purchases`; the first number is the
 * GSH's main number). The bag may get several tracking numbers (`trackings`).
 */

export const GSH = Object.freeze({
  numberMinLength: 5,
  numberMaxLength: 40,
  /** SHEIN order numbers in one GSH (one purchase split by SHEIN). */
  maxNumbers: 10,
  maxNoteLength: 2000,
  /** Orders in one GSH. */
  maxOrders: 200,
  maxPieces: 100_000,
  /** What one SHEIN order number may cost, in riyals. */
  maxPurchaseSar: 1_000_000,
  giftCardMinLength: 4,
  giftCardMaxLength: 40,
  trackingMinLength: 3,
  trackingMaxLength: 60,
  maxTrackingNoteLength: 300,
  /** Tracking numbers on one GSH (one per box, or one per leg of the way). */
  maxTrackings: 20,
  /** The forwarder gives the tracking number a few days after the SHEIN order: older than this without one → flagged. */
  trackingDueDays: 3,
});

export const SHIPPING_METHODS = Object.freeze({
  land: { label: 'بري', description: 'شحن بري' },
  sea: { label: 'بحري', description: 'شحن بحري' },
});

export const SHIPPING_METHOD_LIST = Object.freeze(Object.keys(SHIPPING_METHODS));

export const BATCH_STAGE = Object.freeze({
  ORDERED: 'ordered',
  IN_TRANSIT: 'in_transit',
  IN_SAUDI: 'in_saudi',
  ARRIVED: 'arrived',
});

export const BATCH_STAGE_LIST = Object.freeze(Object.values(BATCH_STAGE));

/** label — badges and tabs; tone — color family (TONES in @3allmoda/ui). */
export const BATCH_STAGE_META = Object.freeze({
  [BATCH_STAGE.ORDERED]: { label: 'مستنية تراك', description: 'اتطلبت من شي إن ولسه مالهاش رقم تراك', tone: 'amber' },
  [BATCH_STAGE.IN_TRANSIT]: { label: 'في الطريق للسعودية', description: 'ليها رقم تراك وفي الطريق للسعودية', tone: 'sky' },
  [BATCH_STAGE.IN_SAUDI]: { label: 'وصلت السعودية', description: 'وصلت السعودية وفي الطريق لمخازننا', tone: 'violet' },
  [BATCH_STAGE.ARRIVED]: { label: 'وصلت المخزن', description: 'الباج وصلت المخزن وطلباتها اتنقلت للفرز', tone: 'emerald' },
});

/** Where a GSH stands in its journey: 0 ordered … 3 arrived (a step only follows the one before it). */
export const batchStageIndex = (stage) => BATCH_STAGE_LIST.indexOf(stage);

/**
 * "gsh 5y8k-20000abc", "#GSH5Y8K20000ABC", Arabic digits → "GSH5Y8K20000ABC" (or null when it can't be a SHEIN order
 * number: letters, digits and dashes only).
 */
export function normalizeGshNumber(value) {
  const raw = toLatinDigits(String(value ?? ''))
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
    .replace(/\s+/g, '');
  const pattern = new RegExp(`^[A-Z0-9][A-Z0-9-]{${GSH.numberMinLength - 1},${GSH.numberMaxLength - 1}}$`);
  return pattern.test(raw) ? raw : null;
}

/**
 * Several SHEIN order numbers typed or pasted in one go (one per line, or separated by spaces / commas)
 * → the raw pieces, in order ("GSH1 GSH2,GSH3" → ['GSH1', 'GSH2', 'GSH3']).
 */
export function splitGshNumbers(text) {
  return String(text ?? '')
    .split(/[\s,،;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

const GIFT_CARD_PATTERN = new RegExp(`^[A-Z0-9]{${GSH.giftCardMinLength},${GSH.giftCardMaxLength}}$`);

/**
 * The number of the gift card a SHEIN order was paid with, as typed ("1234 5678-90ab", Arabic digits)
 * → "1234567890AB", or null when it can't be one (letters and digits only). Never its PIN: that is not stored.
 */
export function normalizeGiftCard(value) {
  const raw = toLatinDigits(String(value ?? ''))
    .toUpperCase()
    .replace(/[\s-]+/g, '');
  return GIFT_CARD_PATTERN.test(raw) ? raw : null;
}

/** Only its last 4 characters show: "1234567890AB" → "••••90AB". */
export const giftCardHint = (card) => `••••${String(card).slice(-4)}`;

/**
 * What a GSH cost in riyals: the sum of its SHEIN numbers' amounts, counted in halalas as integers (never drifts),
 * or null while none is written.
 *   purchasesTotalSar([{ amountSar: 100.1 }, { amountSar: 200.2 }]) → 300.3
 */
export function purchasesTotalSar(purchases = []) {
  let halalas = 0;
  let any = false;
  for (const purchase of purchases) {
    const amount = Number(purchase?.amountSar);
    if (purchase?.amountSar == null || !Number.isFinite(amount)) continue;
    halalas += Math.round(amount * 100);
    any = true;
  }
  return any ? halalas / 100 : null;
}

/**
 * Should this GSH have its tracking number by now? (still `ordered`, older than GSH.trackingDueDays)
 *   trackingDue({ stage: 'ordered', createdAt: '2026-12-01T10:00:00Z' }, now) → { due: true, ageMs }
 */
export function trackingDue({ stage, createdAt }, now = Date.now()) {
  const created = createdAt instanceof Date ? createdAt.getTime() : Date.parse(createdAt ?? '');
  if (stage !== BATCH_STAGE.ORDERED || !Number.isFinite(created)) return { due: false, ageMs: 0 };
  const ageMs = Math.max(0, now - created);
  return { due: ageMs >= GSH.trackingDueDays * 86_400_000, ageMs };
}

/** formatCount(n, GSH_COUNT) → "GSH واحدة", "2 GSH" … */
export const GSH_COUNT = Object.freeze({ zero: 'مفيش GSH', one: 'GSH واحدة', two: '2 GSH', few: 'GSH', many: 'GSH' });

/** formatCount(n, PIECES) → "قطعة واحدة", "قطعتين", "5 قطع", "12 قطعة" */
export const PIECES = Object.freeze({ zero: 'مفيش قطع', one: 'قطعة واحدة', two: 'قطعتين', few: 'قطع', many: 'قطعة' });
