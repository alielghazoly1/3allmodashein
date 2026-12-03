import { Customer } from '../../models/Customer.js';
import { ApiError } from '../../core/ApiError.js';
import { hashPassword } from '../../core/password.js';
import { clearSession, issueSession } from '../../core/session.js';
import { changePasswordHandler, verifyCredentials } from '../../core/credentials.js';
import { toCustomerUser } from '../../serializers/user.serializer.js';

export async function register(req, res) {
  const { name, phone, password } = req.validated.body;

  if (await Customer.exists({ phone })) {
    const message = 'رقم الموبايل ده متسجل قبل كده، سجّل دخول';
    throw ApiError.conflict(message, [{ field: 'phone', message }]);
  }

  const customer = await Customer.create({ name, phone, passwordHash: await hashPassword(password) });
  issueSession(res, 'customer', customer);
  res.status(201).json({ user: toCustomerUser(customer) });
}

export async function login(req, res) {
  const { phone, password } = req.validated.body;
  const customer = await verifyCredentials(Customer, { phone }, password, 'رقم الموبايل أو كلمة المرور غير صحيحة');
  issueSession(res, 'customer', customer);
  res.json({ user: toCustomerUser(customer) });
}

export function logout(_req, res) {
  clearSession(res, 'customer');
  res.json({ message: 'تم تسجيل الخروج' });
}

/** The signed-in customer, or `null` for visitors. */
export function me(req, res) {
  res.json({ user: req.customer ? toCustomerUser(req.customer) : null });
}

export const changePassword = changePasswordHandler('customer', Customer);
