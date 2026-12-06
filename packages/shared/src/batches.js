import { toLatinDigits } from './phone.js';

/**
 * GSH — one big order placed on SHEIN for several customers' orders. The team picks paid orders, buys them on SHEIN
 * as one order and saves its number (SHEIN order numbers start with «GSH») on the group: the orders then follow it as
 * one bag — the tracking number from the forwarder, its way here by land or by sea, its arrival at the warehouse.
 *
 *   ordered ──(tracking number)──► in_transit ──(the bag reached the warehouse)──► arrived
 */

export const GSH = Object.freeze({
  numberMinLength: 5,
  numberMaxLength: 40,
  maxNoteLength: 2000,
  /** Orders in one GSH. */
  maxOrders: 200,
  maxPieces: 100_000,
  trackingMinLength: 3,
  trackingMaxLength: 60,
  maxTrackingNoteLength: 300,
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
  ARRIVED: 'arrived',
});

export const BATCH_STAGE_LIST = Object.freeze(Object.values(BATCH_STAGE));

/** label — badges and tabs; tone — color family (TONES in @3allmoda/ui). */
export const BATCH_STAGE_META = Object.freeze({
  [BATCH_STAGE.ORDERED]: { label: 'مستنية تراك', description: 'اتطلبت من شين ولسه مالهاش رقم تراك', tone: 'amber' },
  [BATCH_STAGE.IN_TRANSIT]: { label: 'في الطريق', description: 'ليها رقم تراك وفي الطريق للمخزن', tone: 'sky' },
  [BATCH_STAGE.ARRIVED]: { label: 'وصلت المخزن', description: 'الباج وصلت المخزن وطلباتها اتنقلت للفرز', tone: 'emerald' },
});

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
