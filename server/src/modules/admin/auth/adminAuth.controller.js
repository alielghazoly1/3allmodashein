import { Admin } from '../../../models/Admin.js';
import { clearSession, issueSession } from '../../../core/session.js';
import { changePasswordHandler, verifyCredentials } from '../../../core/credentials.js';
import { toAdminUser } from '../../../serializers/user.serializer.js';

export async function login(req, res) {
  const { username, password } = req.validated.body;
  const admin = await verifyCredentials(Admin, { username }, password, 'اسم المستخدم أو كلمة المرور غير صحيحة');
  issueSession(res, 'admin', admin);
  res.json({ user: toAdminUser(admin) });
}

export function logout(_req, res) {
  clearSession(res, 'admin');
  res.json({ message: 'تم تسجيل الخروج' });
}

/** The signed-in admin, or `null` for visitors. */
export function me(req, res) {
  res.json({ user: req.admin ? toAdminUser(req.admin) : null });
}

export const changePassword = changePasswordHandler('admin', Admin);
