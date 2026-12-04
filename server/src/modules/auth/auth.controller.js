import { Customer } from '../../models/Customer.js';
import { ApiError } from '../../core/ApiError.js';
import { hashPassword } from '../../core/password.js';
import { endSession, requestLocation, startSession } from '../../core/session.js';
import { changePasswordHandler, verifyCredentials } from '../../core/credentials.js';
import { sessionHandlers } from '../../core/sessionHandlers.js';
import { acquisitionFrom, signOff } from '../../services/presence.js';
import { toCustomerUser } from '../../serializers/user.serializer.js';

/** New account → signed in right away on this device. `source`: where they first came from (WhatsApp, Instagram…). */
export async function register(req, res) {
  const { name, phone, password, source } = req.validated.body;

  if (await Customer.exists({ phone })) {
    const message = 'رقم الموبايل ده متسجل قبل كده، سجّل دخول';
    throw ApiError.conflict(message, [{ field: 'phone', message }]);
  }

  const customer = await Customer.create({
    name,
    phone,
    passwordHash: await hashPassword(password),
    acquisition: acquisitionFrom(source),
    ...requestLocation(req), // { country } — never the city
  });
  await startSession(req, res, 'customer', customer);
  res.status(201).json({ user: toCustomerUser(customer) });
}

export async function login(req, res) {
  const { phone, password } = req.validated.body;
  const customer = await verifyCredentials(req, {
    kind: 'customer',
    Model: Customer,
    filter: { phone },
    identifier: phone,
    password,
    invalidMessage: 'رقم الموبايل أو كلمة المرور غير صحيحة',
  });
  await startSession(req, res, 'customer', customer);
  res.json({ user: toCustomerUser(customer) });
}

/** Ends this device's session on the server too — a copied cookie is useless afterwards. */
export async function logout(req, res) {
  await signOff(await endSession(req, res, 'customer')); // and offline right away
  res.json({ message: 'تم تسجيل الخروج' });
}

/** The signed-in customer, or `null` for visitors. */
export function me(req, res) {
  res.json({ user: req.customer ? toCustomerUser(req.customer) : null });
}

export const changePassword = changePasswordHandler('customer', Customer);
export const sessions = sessionHandlers('customer');
