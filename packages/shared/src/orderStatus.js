import { PERMISSIONS as P } from './roles.js';

/**
 * Order lifecycle (state machine).
 *
 *   pending ──► payment_verified ──► ordered ──► in_warehouse ──► sorted ──► shipping ──► delivered
 *      │                           (in a GSH)
 *      └──► rejected ──(customer uploads a new receipt)──► pending
 *
 * «ordered»: bought on SHEIN as part of a GSH (batches.js) — only reached by putting the order in a GSH, and left
 * again (back to payment_verified) if it is taken out of it before the bag arrives. A team step only: the customer
 * keeps seeing «تم التحقق من الدفع» (CUSTOMER_FLOW, customerStatus).
 *
 * The same definitions drive the API (what is allowed), the admin dashboard
 * (which action buttons to show) and the customer tracking timeline.
 */

export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  PAYMENT_VERIFIED: 'payment_verified',
  ORDERED: 'ordered',
  IN_WAREHOUSE: 'in_warehouse',
  SORTED: 'sorted',
  SHIPPING: 'shipping',
  DELIVERED: 'delivered',
  REJECTED: 'rejected',
});

const S = ORDER_STATUS;

export const ORDER_STATUS_LIST = Object.freeze(Object.values(S));

/** The happy path, in order — used to draw progress bars and timelines (the team's view). */
export const ORDER_FLOW = Object.freeze([
  S.PENDING,
  S.PAYMENT_VERIFIED,
  S.ORDERED,
  S.IN_WAREHOUSE,
  S.SORTED,
  S.SHIPPING,
  S.DELIVERED,
]);

/** What the customer sees of the journey: the team's «ordered» step stays with the team. */
export const CUSTOMER_FLOW = Object.freeze(ORDER_FLOW.filter((status) => status !== S.ORDERED));

/** The status a customer sees: an order bought on SHEIN (in a GSH) is still «تم التحقق من الدفع» for them. */
export const customerStatus = (status) => (status === S.ORDERED ? S.PAYMENT_VERIFIED : status);

/**
 * What the customer can still change on their order (the status is the team's one):
 *   the request (links + what they want) — until the payment is confirmed
 *   the shipping address — until the order reaches the warehouse
 */
export const canCustomerEditRequest = (status) => status === S.PENDING || status === S.REJECTED;
export const canCustomerEditAddress = (status) => [S.PENDING, S.REJECTED, S.PAYMENT_VERIFIED, S.ORDERED].includes(status);

/**
 * label       — short name (badges, filters)
 * step        — name of the stage in a stepper
 * title       — headline the customer sees while the order is in this status
 * description — customer-facing explanation
 * next        — what is happening now, shown on the next (in-progress) step of the timeline
 * teamNext    — the same, as the team sees it (when the customer's wording hides a team step)
 * action      — admin button that moves an order INTO this status
 * tone        — color family used by the UI
 */
export const STATUS_META = Object.freeze({
  [S.PENDING]: {
    label: 'في انتظار تأكيد الدفع',
    step: 'استلام الطلب',
    title: 'جاري التحقق من عملية الدفع',
    description: 'استلمنا الوصل واللينكات، وفريقنا بيراجع عملية الدفع دلوقتي.',
    next: 'جاري التحقق من عملية الدفع',
    tone: 'amber',
  },
  [S.PAYMENT_VERIFIED]: {
    label: 'تم التحقق من الدفع',
    step: 'تأكيد الدفع',
    title: 'تم تأكيد عملية الدفع',
    description: 'طلبك في انتظار الوصول إلى مخازننا.',
    next: 'في انتظار وصول الطلب إلى مخازننا',
    teamNext: 'مستني يتطلب من شين في GSH',
    action: 'تأكيد الدفع',
    tone: 'teal',
  },
  [S.ORDERED]: {
    label: 'اتطلب من شين',
    step: 'الطلب من SHEIN',
    title: 'طلبنا منتجاتك من SHEIN',
    description: 'منتجاتك اتطلبت من SHEIN وهي في الطريق لمخازننا.',
    next: 'منتجاتك في الطريق لمخازننا',
    action: 'إضافة لـ GSH',
    tone: 'fuchsia',
  },
  [S.IN_WAREHOUSE]: {
    label: 'وصل المخزن',
    step: 'الوصول للمخزن',
    title: 'طلبك وصل مخازننا',
    description: 'الطلب وصل وفي انتظار الفرز والتجهيز.',
    next: 'جاري فرز منتجاتك وتجهيزها',
    action: 'وصل المخزن',
    tone: 'indigo',
  },
  [S.SORTED]: {
    label: 'تم الفرز',
    step: 'الفرز',
    title: 'تم فرز منتجاتك',
    description: 'تم فرز وتجهيز منتجاتك للشحن.',
    next: 'جاري تجهيز الطلب للشحن',
    action: 'تم الفرز',
    tone: 'violet',
  },
  [S.SHIPPING]: {
    label: 'جاري الشحن',
    step: 'الشحن',
    title: 'طلبك في الطريق إليك',
    description: 'تم تسليم الطلب لشركة الشحن وجاري توصيله.',
    next: 'الطلب مع شركة الشحن وفي الطريق إليك',
    action: 'تسليم للشحن',
    tone: 'sky',
  },
  [S.DELIVERED]: {
    label: 'تم التوصيل',
    step: 'التوصيل',
    title: 'تم توصيل طلبك',
    description: 'المنتجات وصلتك بالسلامة. نتمنى يكون الطلب عجبك!',
    action: 'تم التوصيل',
    tone: 'emerald',
  },
  [S.REJECTED]: {
    label: 'مرفوض',
    step: 'مرفوض',
    title: 'لم نتمكن من تأكيد الدفع',
    description: 'راجع سبب الرفض وارفع صورة وصل جديدة.',
    action: 'رفض الدفع',
    tone: 'rose',
  },
});

/** from → { to: permission required } */
export const TRANSITIONS = Object.freeze({
  [S.PENDING]: { [S.PAYMENT_VERIFIED]: P.PAYMENTS_REVIEW, [S.REJECTED]: P.PAYMENTS_REVIEW },
  [S.PAYMENT_VERIFIED]: { [S.ORDERED]: P.BATCHES_MANAGE },
  [S.ORDERED]: { [S.IN_WAREHOUSE]: P.WAREHOUSE_MANAGE },
  [S.IN_WAREHOUSE]: { [S.SORTED]: P.WAREHOUSE_MANAGE },
  [S.SORTED]: { [S.SHIPPING]: P.SHIPPING_MANAGE },
  [S.SHIPPING]: { [S.DELIVERED]: P.SHIPPING_MANAGE },
  [S.DELIVERED]: {},
  [S.REJECTED]: {},
});

/** Statuses changed through the generic "update status" endpoints — one order or many at once (no extra data needed). */
export const SIMPLE_STATUS_TARGETS = Object.freeze([S.IN_WAREHOUSE, S.SHIPPING, S.DELIVERED]);

/** The one status an order comes from to reach `to` (every step of the flow has a single way in): 'shipping' → 'sorted'. */
export function previousStatus(to) {
  return Object.keys(TRANSITIONS).find((from) => TRANSITIONS[from][to]) ?? null;
}

/** Permission needed to move an order from → to, or null if the move is not allowed. */
export function transitionPermission(from, to) {
  return TRANSITIONS[from]?.[to] ?? null;
}

/** Statuses an admin holding `permissions` can move an order to, from `status`. */
export function availableTransitions(status, permissions = []) {
  return Object.entries(TRANSITIONS[status] ?? {})
    .filter(([, permission]) => permissions.includes(permission))
    .map(([to]) => to);
}

/** The permission responsible for the next step (to tell admins who is waiting on whom). */
export function nextResponsiblePermission(status) {
  const next = Object.values(TRANSITIONS[status] ?? {});
  return next[0] ?? null;
}

export const flowIndex = (status) => ORDER_FLOW.indexOf(status);

/** Orders that still need the team (not delivered, not waiting on the customer's new receipt). */
export const isActiveOrder = (status) => status !== S.DELIVERED && status !== S.REJECTED;

/**
 * How long an order may stay in each stage before the dashboard flags it «متأخر» (hours).
 * Rejected orders wait on the customer and delivered ones are done: never late.
 */
export const LATE_AFTER_HOURS = Object.freeze({
  [S.PENDING]: 24, // checking the payment: the same day
  [S.PAYMENT_VERIFIED]: 3 * 24, // buying it on SHEIN (in a GSH)
  [S.ORDERED]: 21 * 24, // SHEIN + the forwarder delivering it to our warehouse: up to 3 weeks
  [S.IN_WAREHOUSE]: 3 * 24, // sorting and photos
  [S.SORTED]: 3 * 24, // handing it to the courier
  [S.SHIPPING]: 7 * 24, // the courier delivering it
});

/**
 * Is the order late? `since`: when it entered its current stage (its last timeline step, else its creation).
 *   orderDelay({ status: 'pending', since: '2026-12-01T10:00:00Z' }, now) → { late: true, inStageMs, limitMs }
 */
export function orderDelay({ status, since }, now = Date.now()) {
  const limitHours = LATE_AFTER_HOURS[status];
  const started = since instanceof Date ? since.getTime() : Date.parse(since ?? '');
  if (!limitHours || !Number.isFinite(started)) return { late: false, inStageMs: 0, limitMs: 0 };
  const inStageMs = Math.max(0, now - started);
  const limitMs = limitHours * 3_600_000;
  return { late: inStageMs > limitMs, inStageMs, limitMs };
}

/** formatCount(n, ORDERS) → "طلب واحد", "طلبين", "5 طلبات", "12 طلب" */
export const ORDERS = Object.freeze({ zero: 'مفيش طلبات', one: 'طلب واحد', two: 'طلبين', few: 'طلبات', many: 'طلب' });
/** formatCount(n, PRODUCTS) → "منتج واحد", "منتجين", "5 منتجات", "12 منتج" */
export const PRODUCTS = Object.freeze({ zero: 'مفيش منتجات', one: 'منتج واحد', two: 'منتجين', few: 'منتجات', many: 'منتج' });
/** formatCount(n, PHOTOS) → "صورة واحدة", "صورتين", "5 صور", "12 صورة" */
export const PHOTOS = Object.freeze({ zero: 'مفيش صور', one: 'صورة واحدة', two: 'صورتين', few: 'صور', many: 'صورة' });
/** formatCount(n, LINKS) → "لينك واحد", "لينكين", "5 لينكات", "12 لينك" */
export const LINKS = Object.freeze({ zero: 'مفيش لينكات', one: 'لينك واحد', two: 'لينكين', few: 'لينكات', many: 'لينك' });
