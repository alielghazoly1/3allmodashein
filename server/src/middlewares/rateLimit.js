import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { ApiError } from '../core/ApiError.js';
import { MongoStore } from '../services/rateLimitStore.js';

const MINUTE = 60 * 1000;

/**
 * `name` also prefixes the limiter's counters in MongoDB (shared by every server instance —
 * see services/rateLimitStore.js). `shared: false` keeps the counters in this instance's memory
 * (only for the whole-API flood guard, which runs on every request).
 * Logins are protected separately, per account and network: core/loginGuard.js.
 */
const limiter = (name, { minutes, limit, message, shared = true, ...options }) =>
  rateLimit({
    windowMs: minutes * MINUTE,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    identifier: name,
    skip: () => env.isTest,
    handler: (_req, _res, next) => next(ApiError.tooMany(message)),
    ...(shared && { store: new MongoStore(`${name}:`) }),
    ...options,
  });

/** Whole API, per IP — a flood guard. Generous: many customers can share one mobile-network IP. */
export const apiLimiter = limiter('api', {
  minutes: 15,
  limit: 3000,
  shared: false,
  message: 'طلبات كتير جداً، حاول تاني بعد شوية',
});

/** New accounts, per network. */
export const registerLimiter = limiter('register', {
  minutes: 60,
  limit: 20,
  message: 'اتعمل حسابات كتير من نفس الشبكة — استنى ساعة وجرب تاني، أو كلّم خدمة العملاء',
});

/** Password changes, per signed-in account (each one checks the current password). */
export const passwordChangeLimiter = limiter('password', {
  minutes: 60,
  limit: 10,
  keyGenerator: (req) => `${req.customer ? 'customer' : 'admin'}:${(req.customer ?? req.admin)._id}`,
  message: 'محاولات كتير لتغيير كلمة المرور — استنى ساعة وجرب تاني',
});

/** Google Authenticator codes (and the password that links it), per team member: guessing 6 digits stays hopeless. */
export const authenticatorLimiter = limiter('authenticator', {
  minutes: 15,
  limit: 10,
  keyGenerator: (req) => `admin:${req.admin._id}`,
  message: 'محاولات كتير — استنى ربع ساعة وجرب تاني',
});

/** Uploads, per signed-in customer (generous: customers may place many orders at once). */
export const customerUploadLimiter = limiter('upload', {
  minutes: 60,
  limit: 60,
  keyGenerator: (req) => `customer:${req.customer._id}`,
  message: 'رفعت ملفات كتير في وقت قصير — استنى شوية وجرب تاني',
});

/**
 * Files of the order being prepared, per signed-in customer: a big order is about 10 files (receipt, photos, a voice
 * note), plus the ones swapped or sent again on a weak network. The files never sent are capped too (ORDER_UPLOADS).
 */
export const orderFileLimiter = limiter('order-file', {
  minutes: 60,
  limit: 150,
  keyGenerator: (req) => `customer:${req.customer._id}`,
  message: 'رفعت ملفات كتير في وقت قصير — استنى شوية وجرب تاني',
});

/** Photos the team uploads (waybills, sorting), per team member (generous: a busy day is hundreds). */
export const staffUploadLimiter = limiter('staff-upload', {
  minutes: 60,
  limit: 600,
  keyGenerator: (req) => `admin:${req.admin._id}`,
  message: 'رفعت صور كتير في وقت قصير — استنى شوية وجرب تاني',
});

/**
 * «تسعير شي إن» lookups, per team member. Each one may cost a call of the provider's monthly plan (the same link
 * again is free — services/shein keeps the answer), so a stuck page or a script can't spend the plan.
 */
export const sheinLookupLimiter = limiter('shein', {
  minutes: 10,
  limit: 60,
  keyGenerator: (req) => `admin:${req.admin._id}`,
  message: 'فتحت لينكات كتير في وقت قصير — استنى كام دقيقة وجرب تاني',
});

/** Search by photo at the sorting desk, per team member (each one is real work for the processor). In memory: it must be quick. */
export const photoSearchLimiter = limiter('photo-search', {
  minutes: 10,
  limit: 200,
  shared: false,
  keyGenerator: (req) => `admin:${req.admin._id}`,
  message: 'دوّرت كتير في وقت قصير — استنى كام دقيقة وجرب تاني',
});

/** Support messages, per signed-in customer. */
export const supportLimiter = limiter('support', {
  minutes: 15,
  limit: 30,
  keyGenerator: (req) => `support:${req.customer._id}`,
  message: 'بعت رسايل كتير في وقت قصير — استنى شوية، الفريق هيرد عليك',
});

/**
 * Presence beats, per signed-in device. A page sends about one a minute at most (PRESENCE in shared/tracking.js),
 * so this only stops a broken or hostile client. Counted in memory: a shared counter would cost a database
 * write per beat — the very thing the beats are designed to avoid.
 */
export const presenceLimiter = limiter('presence', {
  minutes: 1,
  limit: 20,
  shared: false,
  keyGenerator: (req) => `presence:${req.authSession._id}`,
  message: 'طلبات كتير جداً، حاول تاني بعد شوية',
});
