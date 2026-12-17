import { z } from 'zod';
import { toLatinDigits } from './phone.js';

/**
 * «تصفير بيانات التجربة» — TEMPORARY, only while the platform is being tried out. The owner wipes every order, customer
 * and GSH behind a Google Authenticator code and a sentence typed by hand. To remove it: delete this file,
 * server/src/modules/admin/data-reset, server/src/models/AdminAuthenticator.js, server/tests/dataReset.test.js,
 * apps/admin/src/features/data-reset, and their lines in index.js, admin.routes.js, SettingsPage.jsx (+ DATA_RESET in roles.js).
 */
export const RESET_PHRASE = 'امسح كل البيانات';

/** The 6 digits the app shows («123 456» and Arabic digits welcome). */
const codeSchema = z
  .string({ error: 'اكتب الكود من Google Authenticator' })
  .max(20, 'الكود 6 أرقام')
  .transform((value) => toLatinDigits(value).replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{6}$/, 'الكود 6 أرقام'));

/** POST /admin/data-reset/authenticator — linking the app starts with the account's password. */
export const linkAuthenticatorSchema = z.strictObject({ password: z.string({ error: 'اكتب كلمة المرور' }).min(1, 'اكتب كلمة المرور').max(200) });

/** POST …/authenticator/confirm · …/authenticator/unlink */
export const authenticatorCodeSchema = z.strictObject({ code: codeSchema });

/** POST /admin/data-reset */
export const dataResetSchema = z.strictObject({
  code: codeSchema,
  phrase: z
    .string({ error: `اكتب «${RESET_PHRASE}»` })
    .trim()
    .refine((value) => value === RESET_PHRASE, `اكتب «${RESET_PHRASE}» بالظبط`),
});
