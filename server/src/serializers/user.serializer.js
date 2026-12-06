import { permissionsForRoles } from '@3allmoda/shared';

/** What a customer sees about their own account. */
export const toCustomerUser = (customer) => ({
  id: String(customer._id),
  name: customer.name,
  phone: customer.phone,
  /** The shipping address of their last order — the next one starts with it. */
  address: customer.address?.governorate
    ? { governorate: customer.address.governorate, area: customer.address.area, details: customer.address.details }
    : null,
  createdAt: customer.createdAt,
});

/** A customer as listed in the admin dashboard. */
export const toAdminCustomer = (customer) => ({
  id: String(customer._id),
  name: customer.name,
  phone: customer.phone,
  isActive: customer.isActive,
  ordersCount: customer.ordersCount ?? 0,
  lastOrderAt: customer.lastOrderAt ?? null,
  lastLoginAt: customer.lastLoginAt ?? null,
  createdAt: customer.createdAt,
  // tracking (services/presence.js)
  source: customer.acquisition?.channel ? { channel: customer.acquisition.channel, label: customer.acquisition.label ?? null } : null,
  visits: customer.visits ?? 0,
  lastSeenAt: customer.lastSeenAt ?? null,
  onlineUntil: customer.onlineUntil ?? null,
  country: customer.country ?? null, // ISO code (EG) — never the city
});

/** An admin account (never includes the password hash). */
export const toAdminUser = (admin) => ({
  id: String(admin._id),
  name: admin.name,
  username: admin.username,
  roles: admin.roles,
  permissions: permissionsForRoles(admin.roles),
  isActive: admin.isActive,
  lastLoginAt: admin.lastLoginAt ?? null,
  createdAt: admin.createdAt,
});
