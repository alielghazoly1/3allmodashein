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
   * «التسعير»: the order's price in riyals, its riyal rate (which give what is left to pay on delivery) and how many
   * products it has — saved, the order can be bought. One person's job, apart from confirming the money.
   */
  ORDERS_PRICE: 'orders:price',
  /** «تسعير شي إن»: read a SHEIN product / bag link from the Saudi store and price it in pounds (shein.js). */
  SHEIN_LOOKUP: 'shein:lookup',
  /**
   * Change what a customer asked for — the bag link, the words, the photos (a piece sold out, a bag sent without
   * photos…). Every change is kept with who made it and can be undone. The owner gives it to the members they choose.
   */
  ORDERS_EDIT: 'orders:edit',
  /** «النواقص»: write what is missing from an order and settle it — everyone in the company. */
  SHORTAGES_MANAGE: 'shortages:manage',
  /** Wipe the test data (orders, customers…) behind a Google Authenticator code — the owner, while testing. */
  DATA_RESET: 'data:reset',
});

export const ROLES = Object.freeze({
  OWNER: 'owner',
  ACCOUNTANT: 'accountant',
  PURCHASING: 'purchasing',
  /** «مسؤول التسعير» — stored as 'splitter' (its first name): members already hold it. */
  PRICING: 'splitter',
  TRACKING: 'tracking',
  SAUDI: 'saudi',
  WAREHOUSE: 'warehouse',
  SHIPPING: 'shipping',
  SUPPORT: 'support',
  /** «تعديل طلبات العملاء» — given on its own, on top of a member's job. */
  EDITOR: 'editor',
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
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHORTAGES_MANAGE, P.FINANCE_READ, P.PAYMENTS_REVIEW],
  },
  [ROLES.PRICING]: {
    label: 'مسؤول التسعير',
    description: 'كتابة سعر الأوردر بالريال وسعر الريال وعدد المنتجات (والباقي على العميل بيتحسب) — وبعدها الطلب يبقى جاهز يتطلب من شي إن',
    permissions: [P.ORDERS_PRICE, P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHORTAGES_MANAGE],
  },
  [ROLES.PURCHASING]: {
    label: 'مسؤول الـ GSH',
    description: 'طلب الأوردرات المتسعّرة من شي إن وتجميعها في GSH، بالمبلغ بالريال وبطاقة الهدية لكل رقم',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHORTAGES_MANAGE, P.BATCHES_READ, P.BATCHES_MANAGE],
  },
  [ROLES.TRACKING]: {
    label: 'مسؤول التراك',
    description: 'إضافة رقم التراك لكل GSH ومتابعتها لحد ما توصل المخزن',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHORTAGES_MANAGE, P.BATCHES_READ, P.TRACKING_MANAGE],
  },
  [ROLES.SAUDI]: {
    label: 'مسؤول وصول السعودية',
    description: 'تأكيد وصول الباجات للسعودية بعد التراك، عشان تكمّل طريقها لمخازننا',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHORTAGES_MANAGE, P.BATCHES_READ, P.SAUDI_RECEIVE],
  },
  [ROLES.WAREHOUSE]: {
    label: 'مسؤول الفرز',
    description: 'استلام الطلبات والباجات في المخزن، فرزها ورفع صور المنتجات',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHORTAGES_MANAGE, P.WAREHOUSE_MANAGE, P.BATCHES_READ],
  },
  [ROLES.SHIPPING]: {
    label: 'مسؤول الشحن',
    description: 'تسليم الطلبات لشركة الشحن، الباقي المطلوب تحصيله من كل عميل، وتأكيد وصولها',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHORTAGES_MANAGE, P.SHIPPING_MANAGE],
  },
  [ROLES.SUPPORT]: {
    label: 'خدمة العملاء',
    description: 'الرد على رسائل العملاء ومتابعة أي طلب أو عميل',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHORTAGES_MANAGE],
  },
  [ROLES.EDITOR]: {
    label: 'تعديل طلبات العملاء',
    description: 'تغيير لينك الباك وكلام العميل وصوره (قطعة خلصت، باج من غير صور…) — كل تعديل متسجل باسمه ويترجع',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.SHORTAGES_MANAGE, P.ORDERS_EDIT],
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
 * Who prices an order (its price in riyals, its riyal rate, how many products): «مسؤول التسعير» (and the owner). The
 * payment reviewer only confirms the money and its amount.
 */
export const canPriceOrders = (permissions = []) => permissions.includes(P.ORDERS_PRICE);

/**
 * Who sees the order's payment (the receipt photo, the amount received, the price and the balance): whoever sees money,
 * and whoever prices it (they work out what is left). Money stats stay with FINANCE_READ.
 */
export const canSeeReceipt = (permissions = []) => permissions.includes(P.FINANCE_READ) || canPriceOrders(permissions);
