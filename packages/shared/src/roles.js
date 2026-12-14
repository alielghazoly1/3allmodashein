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
  /**
   * «تقسيم المنتجات»: split an order into what to buy and price it (the order in riyals and its riyal rate — which
   * gives what is left to pay on delivery); both saved, the order can be bought. One person's job, apart from
   * confirming the money.
   */
  PRODUCTS_SPLIT: 'products:split',
  /** «تسعير شي إن»: read a SHEIN product / bag link from the Saudi store and price it in pounds (shein.js). */
  SHEIN_LOOKUP: 'shein:lookup',
});

export const ROLES = Object.freeze({
  OWNER: 'owner',
  ACCOUNTANT: 'accountant',
  PURCHASING: 'purchasing',
  SPLITTER: 'splitter',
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
    description: 'مراجعة الوصولات، تأكيد أو رفض الدفع وتسجيل المبلغ اللي وصل',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.FINANCE_READ, P.PAYMENTS_REVIEW],
  },
  [ROLES.SPLITTER]: {
    label: 'مسؤول التقسيم',
    description: 'تقسيم طلب العميل لمنتجات وكتابة سعر الأوردر بالريال وسعر الريال (والباقي بيتحسب) — وبعدها الطلب يبقى جاهز يتطلب من شين',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.PRODUCTS_SPLIT],
  },
  [ROLES.PURCHASING]: {
    label: 'مسؤول الـ GSH',
    description: 'طلب الأوردرات المتقسمة من شين وتجميعها في GSH',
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

/**
 * Who splits an order (its product list — links, photos, notes —, its price in riyals and riyal rate, and the split's
 * confirmation): «مسؤول التقسيم» (and the owner). The payment reviewer only confirms the money and its amount.
 */
export const PRODUCTS_EDIT_PERMISSIONS = Object.freeze([P.PRODUCTS_SPLIT]);

export const canEditProducts = (permissions = []) => PRODUCTS_EDIT_PERMISSIONS.some((permission) => permissions.includes(permission));

/**
 * Who sees the order's payment (the receipt photo, the amount received, the price and the balance): whoever sees money,
 * and whoever splits it (they price it and work out what is left). Money stats stay with FINANCE_READ.
 */
export const canSeeReceipt = (permissions = []) => permissions.includes(P.FINANCE_READ) || canEditProducts(permissions);
