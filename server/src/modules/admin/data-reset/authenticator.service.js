import { Secret, TOTP } from 'otpauth';
import { Admin } from '../../../models/Admin.js';
import { AdminAuthenticator } from '../../../models/AdminAuthenticator.js';
import { ApiError } from '../../../core/ApiError.js';
import { SECRET, seal, tryOpen } from '../../../core/secrets.js';
import { verifyPassword } from '../../../core/password.js';

/** What Google Authenticator expects: SHA-1, 6 digits, 30 seconds. */
const PERIOD = 30;
const totpOf = (secret, label) => new TOTP({ issuer: '3allmoda', label, algorithm: 'SHA1', digits: 6, period: PERIOD, secret: Secret.fromBase32(secret) });

const wrongCode = () => ApiError.unprocessable('الكود مش صحيح أو انتهى', [{ field: 'code', message: 'الكود مش صحيح أو انتهى — اكتب الكود الظاهر دلوقتي' }]);

export const isLinked = async (admin) => Boolean(await AdminAuthenticator.exists({ _id: admin._id, confirmedAt: { $exists: true } }));

/**
 * A new secret for the app to scan — behind the account's password (an open laptop is not enough), and never over a
 * linked one (that needs its code: unlink first). Opens nothing until confirmed.
 */
export async function startLink(admin, password) {
  const account = await Admin.findById(admin._id).select('+passwordHash');
  if (!(await verifyPassword(account.passwordHash, password))) {
    throw ApiError.unprocessable('كلمة المرور غير صحيحة', [{ field: 'password', message: 'كلمة المرور غير صحيحة' }]);
  }
  const secret = new Secret({ size: 20 }).base32;
  try {
    await AdminAuthenticator.updateOne(
      { _id: admin._id, confirmedAt: { $exists: false } },
      { $set: { secret: seal(secret, SECRET.authenticator), lastStep: 0 } },
      { upsert: true },
    );
  } catch (err) {
    if (err?.code === 11000) throw ApiError.conflict('Google Authenticator مربوط بالفعل على حسابك', undefined, 'ALREADY_LINKED');
    throw err;
  }
  return { secret, uri: totpOf(secret, admin.username).toString() };
}

/** Uses a code: right, of now (± 30 seconds), and never used before — one atomic write decides. */
async function consumeCode(admin, code, { confirmed }) {
  const entry = await AdminAuthenticator.findById(admin._id).lean();
  if (!entry || Boolean(entry.confirmedAt) !== confirmed) {
    throw ApiError.conflict(confirmed ? 'اربط Google Authenticator الأول' : 'ابدأ الربط من الأول', undefined, 'NOT_LINKED');
  }
  const secret = tryOpen(entry.secret, SECRET.authenticator);
  if (!secret) throw ApiError.conflict('مفتاح السيرفر اتغيّر — لازم تربط Google Authenticator من الأول', undefined, 'SECRET_UNREADABLE');

  const now = Date.now();
  const delta = totpOf(secret, admin.username).validate({ token: code, window: 1, timestamp: now });
  if (delta === null) throw wrongCode();
  const step = Math.floor(now / 1000 / PERIOD) + delta;
  const used = await AdminAuthenticator.updateOne(
    { _id: admin._id, 'secret.data': entry.secret.data, lastStep: { $lt: step }, confirmedAt: { $exists: confirmed } },
    { $set: { lastStep: step, ...(!confirmed && { confirmedAt: new Date() }) } },
  );
  if (!used.matchedCount) throw wrongCode();
}

export const confirmLink = (admin, code) => consumeCode(admin, code, { confirmed: false });
export const assertCode = (admin, code) => consumeCode(admin, code, { confirmed: true });

export async function unlink(admin, code) {
  await assertCode(admin, code);
  await AdminAuthenticator.deleteOne({ _id: admin._id });
}
