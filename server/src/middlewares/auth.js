import { ApiError } from '../core/ApiError.js';
import { resolveSession } from '../core/session.js';

/**
 * Reads the session cookie and loads the session and its account from the database on every
 * request — so logging out, a disabled account or a changed password takes effect immediately.
 * Sets req.customer / req.admin and req.authSession (the device's session).
 */
const authenticate =
  (kind, { optional = false } = {}) =>
  async (req, res, next) => {
    const { account, expired } = await resolveSession(req, res, kind);

    if (!account && !optional) {
      throw expired
        ? ApiError.unauthorized('انتهت الجلسة، سجّل دخول تاني', 'SESSION_EXPIRED')
        : ApiError.unauthorized(undefined, 'UNAUTHENTICATED');
    }

    req[kind] = account ?? null;
    next();
  };

export const requireCustomer = authenticate('customer');
export const requireAdmin = authenticate('admin');

/** For "who am I?" checks: a visitor without a session gets `null` instead of a 401. */
export const optionalCustomer = authenticate('customer', { optional: true });
export const optionalAdmin = authenticate('admin', { optional: true });

/** Use after requireAdmin: the admin must hold every listed permission. */
export const requirePermission =
  (...permissions) =>
  (req, _res, next) => {
    const granted = req.admin?.permissions ?? [];
    if (!permissions.every((permission) => granted.includes(permission))) throw ApiError.forbidden();
    next();
  };

/** Use after requireAdmin: the admin must hold at least one of the listed permissions. */
export const requireAnyPermission =
  (...permissions) =>
  (req, _res, next) => {
    const granted = req.admin?.permissions ?? [];
    if (!permissions.some((permission) => granted.includes(permission))) throw ApiError.forbidden();
    next();
  };
