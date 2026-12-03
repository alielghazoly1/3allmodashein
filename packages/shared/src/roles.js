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
});

export const ROLES = Object.freeze({
  OWNER: 'owner',
  ACCOUNTANT: 'accountant',
  WAREHOUSE: 'warehouse',
  SHIPPING: 'shipping',
  SUPPORT: 'support',
});

const P = PERMISSIONS;

export const ROLE_META = Object.freeze({
  [ROLES.OWNER]: {
    label: 'المالك',
    description: 'صلاحيات كاملة: الإيرادات والأرباح، إدارة الفريق والعملاء',
    permissions: Object.values(P),
  },
  [ROLES.ACCOUNTANT]: {
    label: 'مراجع المدفوعات',
    description: 'مراجعة الوصولات، تأكيد أو رفض الدفع وتسجيل المبلغ الواصل',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.FINANCE_READ, P.PAYMENTS_REVIEW],
  },
  [ROLES.WAREHOUSE]: {
    label: 'مسؤول الفرز',
    description: 'استلام الطلبات في المخزن، فرزها ورفع صور المنتجات',
    permissions: [P.ORDERS_READ, P.CUSTOMERS_READ, P.SUPPORT_MANAGE, P.WAREHOUSE_MANAGE],
  },
  [ROLES.SHIPPING]: {
    label: 'مسؤول الشحن',
    description: 'تسليم الطلبات لشركة الشحن وتأكيد وصولها للعميل',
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
