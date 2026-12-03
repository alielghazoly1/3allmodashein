import { ApiError } from '../core/ApiError.js';
import { SESSION, clearSession, readSessionToken } from '../core/session.js';
import { Customer } from '../models/Customer.js';
import { Admin } from '../models/Admin.js';

const MODELS = { customer: Customer, admin: Admin };

/**
 * Reads the session cookie, verifies the signature and re-checks the account in
 * the database on every request — so a disabled account or a changed password
 * takes effect immediately.
 */
const authenticate =
  (kind, { optional = false } = {}) =>
  async (req, res, next) => {
    const token = req.cookies?.[SESSION[kind].cookie];
    const payload = token ? readSessionToken(kind, token) : null;
    const account = payload ? await MODELS[kind].findById(payload.sub) : null;
    const valid = account?.isActive && account.tokenVersion === payload.tv;

    if (!valid) {
      if (token) clearSession(res, kind);
      if (!optional) {
        throw token
          ? ApiError.unauthorized('انتهت الجلسة، سجّل دخول تاني', 'SESSION_EXPIRED')
          : ApiError.unauthorized(undefined, 'UNAUTHENTICATED');
      }
    }

    req[kind] = valid ? account : null;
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
