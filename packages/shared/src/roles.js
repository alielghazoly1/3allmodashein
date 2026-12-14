/**
 * Role-based access control.
 * Every admin has one or more roles; a role is just a named bundle of permissions.
 * The API checks permissions (never role names), so adding a new role = one entry below.
 */

export const PERMISSIONS = Object.freeze({
  ORDERS_READ: 'orders:read',
  CUSTOMERS_READ: 'customers:read',
  CUSTOMERS_MANAGE: 'customers:manage',
  FINANCE_READ: 'finance:read',
  PAYMENTS_REVIEW: 'payments:review',
  WAREHOUSE_MANAGE: 'warehouse:manage',
  SHIPPING_MANAGE: 'shipping:manage',
  STATS_READ: 'stats:read',
  ADMINS_MANAGE: 'admins:manage',
  SUPPORT_MANAGE: 'support:manage',
  SETTINGS_MANAGE: 'settings:manage',
  ACTIVITY_READ: 'activity:read',
  /**
   * GSH (batches.js): see them / make them from paid orders and keep their details / add their tracking number /
   * confirm the bag reached Saudi Arabia. (Its arrival at our warehouse is the warehouse's.)
   */
  BATCHES_READ: 'batches:read',
  BATCHES_MANAGE: 'batches:manage',
  TRACKING_MANAGE: 'tracking:manage',
  SAUDI_RECEIVE: 'saudi:receive',
  /** «تسعير شي إن»: read a SHEIN product / bag link from the Saudi store and price it in pounds (shein.js). */
  SHEIN_LOOKUP: 'shein:lookup',
});

export const ROLES = Object.freeze({
  OWNER: 'owner',
  ACCOUNTANT: 'accountant',
  PURCHASING: 'purchasing',
  TRACKING: 'tracking',
  SAUDI: 'saudi',
  WAREHOUSE: 'warehouse',
  SHIPPING: 'shipping',
  SUPPORT: 'support',
});

const P = PERMISSIONS;

export const ROLE_META = Object.freeze({
  [ROLES.OWNER]: {
    label: 'المالك',
    description: 'صلاحيات كاملة: الإيرادات وأسعار الأوردرات، إدارة الفريق والعملاء',
    permissions: Object.values(P),
  },
  [ROLES.ACCOUNTANT]: {
    label: 'مراجع المدفوعات',
    description: 'مراجعة الوصولات، تأكيد أو رفض الدفع وتسجيل المبلغ الواصل',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.FINANCE_READ, P.PAYMENTS_REVIEW],
  },
  [ROLES.PURCHASING]: {
    label: 'مسؤول الـ GSH',
    description: 'طلب الأوردرات المدفوعة من شين وتجميعها في GSH، وتجهيز منتجات كل طلب',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.BATCHES_READ, P.BATCHES_MANAGE],
  },
  [ROLES.TRACKING]: {
    label: 'مسؤول التراك',
    description: 'إضافة رقم التراك لكل GSH ومتابعتها لحد ما توصل المخزن',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.BATCHES_READ, P.TRACKING_MANAGE],
  },
  [ROLES.SAUDI]: {
    label: 'مسؤول وصول السعودية',
    description: 'تأكيد وصول الباجات للسعودية بعد التراك، عشان تكمّل طريقها لمخازننا',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.BATCHES_READ, P.SAUDI_RECEIVE],
  },
  [ROLES.WAREHOUSE]: {
    label: 'مسؤول الفرز',
    description: 'استلام الطلبات والباجات في المخزن، فرزها ورفع صور المنتجات',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.WAREHOUSE_MANAGE, P.BATCHES_READ],
  },
  [ROLES.SHIPPING]: {
    label: 'مسؤول الشحن',
    description: 'تسليم الطلبات لشركة الشحن مع بوليصة الشحن، وتأكيد وصولها للعميل',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHIPPING_MANAGE],
  },
  [ROLES.SUPPORT]: {
    label: 'خدمة العملاء',
    description: 'الرد على رسائل العملاء ومتابعة أي طلب أو عميل',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE],
  },
});

export const ROLE_LIST = Object.freeze(Object.keys(ROLE_META));

/** Union of the permissions granted by a list of roles. */
export function permissionsForRoles(roles = []) {
  return [...new Set(roles.flatMap((role) => ROLE_META[role]?.permissions ?? []))];
}

export function rolesHavePermission(roles, permission) {
  return roles.some((role) => ROLE_META[role]?.permissions.includes(permission));
}

/** Who prepares an order's product list (links, photos and notes — team only): the payment reviewer and the GSH buyer. */
export const PRODUCTS_EDIT_PERMISSIONS = Object.freeze([P.PAYMENTS_REVIEW, P.BATCHES_MANAGE]);

export const canEditProducts = (permissions = []) => PRODUCTS_EDIT_PERMISSIONS.some((permission) => permissions.includes(permission));
