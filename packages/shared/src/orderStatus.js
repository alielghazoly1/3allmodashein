import { PERMISSIONS as P } from './roles.js';

/**
 * Order lifecycle (state machine).
 *
 *   pending ──► payment_verified ──► in_warehouse ──► sorted ──► shipping ──► delivered
 *      │
 *      └──► rejected ──(customer uploads a new receipt)──► pending
 *
 * The same definitions drive the API (what is allowed), the admin dashboard
 * (which action buttons to show) and the customer tracking timeline.
 */

export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  PAYMENT_VERIFIED: 'payment_verified',
  IN_WAREHOUSE: 'in_warehouse',
  SORTED: 'sorted',
  SHIPPING: 'shipping',
  DELIVERED: 'delivered',
  REJECTED: 'rejected',
});

const S = ORDER_STATUS;

export const ORDER_STATUS_LIST = Object.freeze(Object.values(S));

/** The happy path, in order — used to draw progress bars and timelines. */
export const ORDER_FLOW = Object.freeze([
  S.PENDING,
  S.PAYMENT_VERIFIED,
  S.IN_WAREHOUSE,
  S.SORTED,
  S.SHIPPING,
  S.DELIVERED,
]);

/**
 * label       — short name (badges, filters)
 * step        — name of the stage in a stepper
 * title       — headline the customer sees while the order is in this status
 * description — customer-facing explanation
 * next        — what is happening now, shown on the next (in-progress) step of the timeline
 * action      — admin button that moves an order INTO this status
 * tone        — color family used by the UI
 */
export const STATUS_META = Object.freeze({
  [S.PENDING]: {
    label: 'في انتظار التأكيد',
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
    action: 'تأكيد الدفع',
    tone: 'teal',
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
  [S.PAYMENT_VERIFIED]: { [S.IN_WAREHOUSE]: P.WAREHOUSE_MANAGE },
  [S.IN_WAREHOUSE]: { [S.SORTED]: P.WAREHOUSE_MANAGE },
  [S.SORTED]: { [S.SHIPPING]: P.SHIPPING_MANAGE },
  [S.SHIPPING]: { [S.DELIVERED]: P.SHIPPING_MANAGE },
  [S.DELIVERED]: {},
  [S.REJECTED]: {},
});

/** Statuses changed through the generic "update status" endpoint (no extra data needed). */
export const SIMPLE_STATUS_TARGETS = Object.freeze([S.IN_WAREHOUSE, S.SHIPPING, S.DELIVERED]);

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
