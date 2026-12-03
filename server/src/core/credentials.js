import { ApiError } from './ApiError.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password.js';
import { issueSession } from './session.js';
import { LOGIN_PROTECTION } from '../models/plugins/loginProtection.js';

/**
 * Shared sign-in logic for customers and admins:
 * - same error for "unknown account" and "wrong password" (no account enumeration)
 * - constant-ish timing, brute-force lock, disabled accounts refused.
 */
export async function verifyCredentials(Model, filter, password, invalidMessage) {
  const account = await Model.findOne(filter).select('+passwordHash +failedLoginAttempts +lockUntil');

  if (!account) {
    await burnPasswordCheck(password);
    throw ApiError.unauthorized(invalidMessage, 'INVALID_CREDENTIALS');
  }
  if (account.isLocked()) {
    throw ApiError.tooMany(
      `تم إيقاف الدخول مؤقتاً بسبب محاولات خاطئة كتير، حاول بعد ${LOGIN_PROTECTION.lockMinutes} دقيقة`,
      'ACCOUNT_LOCKED',
    );
  }
  if (!(await verifyPassword(account.passwordHash, password))) {
    await Model.recordFailedLogin(account._id);
    throw ApiError.unauthorized(invalidMessage, 'INVALID_CREDENTIALS');
  }
  if (!account.isActive) throw ApiError.forbidden('الحساب ده موقوف — تواصل مع خدمة العملاء', 'ACCOUNT_DISABLED');

  await Model.recordSuccessfulLogin(account._id);
  return account;
}

/**
 * PATCH /password for the signed-in account. Other devices are signed out
 * (token version bump) while the current device gets a fresh session.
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

    issueSession(res, kind, account);
    res.json({ message: 'تم تغيير كلمة المرور' });
  };
}
