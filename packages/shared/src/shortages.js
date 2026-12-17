import { z } from 'zod';
import { ORDER_STATUS as S } from './orderStatus.js';
import { ROLES } from './roles.js';
import { sanitizeText } from './text.js';
import { toLatinDigits } from './phone.js';

/**
 * «النواقص» — something missing from an order, found when the bag is opened, or later (even once delivered: the
 * customer says a piece is missing). Team only: the customer never sees it. Anyone working in the company sees them
 * on their own page and writes, settles or reopens them; a shortage written by mistake is deleted by whoever wrote it,
 * or the owner.
 *
 * Each shortage is one line: what is missing and how many pieces. It stays open until someone writes how it was
 * settled (refunded, sent later…). Every change is in the activity log with who did it.
 */

export const SHORTAGE_LIMITS = Object.freeze({
  /** Shortages of one order (open and settled). */
  maxPerOrder: 30,
  maxWhatLength: 300,
  maxResolutionLength: 300,
  maxQty: 99,
});

/** A shortage can be reported from the moment the order reaches our warehouse — and after, even once delivered. */
export const SHORTAGE_STATUSES = Object.freeze([S.IN_WAREHOUSE, S.SORTED, S.SHIPPING, S.DELIVERED]);
export const canReportShortage = (status) => SHORTAGE_STATUSES.includes(status);

export const SHORTAGES = Object.freeze({ zero: 'مفيش نواقص', one: 'نقص واحد', two: 'نقصين', few: 'نواقص', many: 'نقص' });

/** The shortages page's tabs: orders with one still open · orders whose shortages are all settled. */
export const SHORTAGE_STATES = Object.freeze(['open', 'resolved']);

/**
 * A shortage written by mistake: deleted by whoever wrote it, or the owner (the others settle it instead).
 *   canDeleteShortage({ id: member.id, roles: member.roles }, { byId })
 */
export const canDeleteShortage = (member, shortage) =>
  Boolean(member?.roles?.includes(ROLES.OWNER) || (shortage?.byId && member?.id && String(shortage.byId) === String(member.id)));

const text = (max, required, tooLong) =>
  z
    .string({ error: required })
    .max(max * 2, tooLong)
    .transform((value) => sanitizeText(value))
    .pipe(z.string().min(1, required).max(max, tooLong));

const qty = z.preprocess(
  (value) => (value === '' || value === null || value === undefined ? 1 : Number(toLatinDigits(String(value)).trim())),
  z.number({ error: 'العدد لازم يكون رقم' }).int('العدد لازم يكون رقم صحيح').min(1, 'أقل عدد 1').max(SHORTAGE_LIMITS.maxQty, `أقصى عدد ${SHORTAGE_LIMITS.maxQty}`),
);

/** POST /admin/orders/:id/shortages — what is missing, and how many pieces. */
export const shortageSchema = z.strictObject({
  what: text(SHORTAGE_LIMITS.maxWhatLength, 'اكتب إيه اللي ناقص', `الوصف أقصى حد ${SHORTAGE_LIMITS.maxWhatLength} حرف`),
  qty,
});

/** PATCH /admin/orders/:id/shortages/:shortageId — settle it (how), or open it again. */
export const shortageResolveSchema = z.discriminatedUnion(
  'resolved',
  [
    z.strictObject({
      resolved: z.literal(true),
      resolution: text(SHORTAGE_LIMITS.maxResolutionLength, 'اكتب اتحل إزاي (مثلاً: رجّعنا الفلوس، هيتبعت في الطلب الجاي)', `أقصى حد ${SHORTAGE_LIMITS.maxResolutionLength} حرف`),
    }),
    z.strictObject({ resolved: z.literal(false) }),
  ],
  { error: 'حدّث الصفحة وجرب تاني' },
);
