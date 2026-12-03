import { ApiError } from './ApiError.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password.js';
import { revokeSessions, startSession } from './session.js';
import { assertLoginAllowed, clearLoginFailures, recordLoginFailure } from './loginGuard.js';
import { LOGIN_PROTECTION } from '../models/plugins/loginProtection.js';

/**
 * Shared sign-in check for customers and admins:
 * - password guessing stopped per account + network (loginGuard) and per account (lock)
 * - same error for "unknown account" and "wrong password", with the same timing (no account enumeration)
 * - disabled accounts refused.
 *
 *   const account = await verifyCredentials(req, { kind: 'customer', Model: Customer, filter: { phone }, identifier: phone, password, invalidMessage })
 */
export async function verifyCredentials(req, { kind, Model, filter, identifier, password, invalidMessage }) {
  await assertLoginAllowed(kind, identifier, req);

  const account = await Model.findOne(filter).select('+passwordHash +failedLoginAttempts +lockUntil');
  const rejectCredentials = async () => {
    await recordLoginFailure(kind, identifier, req);
    return ApiError.unauthorized(invalidMessage, 'INVALID_CREDENTIALS');
  };

  if (!account) {
    await burnPasswordCheck(password);
    throw await rejectCredentials();
  }
  if (account.isLocked()) {
    throw ApiError.tooMany(
      `تم إيقاف الدخول مؤقتاً بسبب محاولات خاطئة كتير، حاول بعد ${LOGIN_PROTECTION.lockMinutes} دقيقة`,
      'ACCOUNT_LOCKED',
    );
  }
  if (!(await verifyPassword(account.passwordHash, password))) {
    await Model.recordFailedLogin(account._id);
    throw await rejectCredentials();
  }
  if (!account.isActive) throw ApiError.forbidden('الحساب ده موقوف — تواصل مع خدمة العملاء', 'ACCOUNT_DISABLED');

  await Promise.all([Model.recordSuccessfulLogin(account._id), clearLoginFailures(kind, identifier, req)]);
  return account;
}

/**
 * PATCH /password for the signed-in account. Every other device is signed out,
 * and this device continues with a brand-new session.
 */
export function changePasswordHandler(kind, Model) {
  return async (req, res) => {
    const { currentPassword, newPassword } = req.validated.body;
    const account = await Model.findById(req[kind]._id).select('+passwordHash');

    if (!(await verifyPassword(account.passwordHash, currentPassword))) {
      const message = 'كلمة المرور الحالية غير صحيحة';
      throw ApiError.badRequest(message, [{ field: 'currentPassword', message }]);
    }

    account.passwordHash = await hashPassword(newPassword);
    account.tokenVersion += 1;
    await account.save();

    await revokeSessions(kind, account._id);
    await startSession(req, res, kind, account);
    res.json({ message: 'تم تغيير كلمة المرور' });
  };
}
