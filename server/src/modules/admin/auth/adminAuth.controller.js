import { Admin } from '../../../models/Admin.js';
import { endSession, startSession } from '../../../core/session.js';
import { changePasswordHandler, verifyCredentials } from '../../../core/credentials.js';
import { sessionHandlers } from '../../../core/sessionHandlers.js';
import { toAdminUser } from '../../../serializers/user.serializer.js';

export async function login(req, res) {
  const { username, password } = req.validated.body;
  const admin = await verifyCredentials(req, {
    kind: 'admin',
    Model: Admin,
    filter: { username },
    identifier: username,
    password,
    invalidMessage: 'اسم المستخدم أو كلمة المرور غير صحيحة',
  });
  await startSession(req, res, 'admin', admin);
  res.json({ user: toAdminUser(admin) });
}

export async function logout(req, res) {
  await endSession(req, res, 'admin');
  res.json({ message: 'تم تسجيل الخروج' });
}

/** The signed-in admin, or `null` for visitors. */
export function me(req, res) {
  res.json({ user: req.admin ? toAdminUser(req.admin) : null });
}

export const changePassword = changePasswordHandler('admin', Admin);
export const sessions = sessionHandlers('admin');
