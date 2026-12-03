import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { ApiError } from '../core/ApiError.js';

const MINUTE = 60 * 1000;

const limiter = ({ minutes, limit, message, ...options }) =>
  rateLimit({
    windowMs: minutes * MINUTE,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env.isTest,
    handler: (_req, _res, next) => next(ApiError.tooMany(message)),
    ...options,
  });

/** Whole API, per IP. */
export const apiLimiter = limiter({
  minutes: 15,
  limit: 1000,
  message: 'طلبات كتير جداً، حاول تاني بعد شوية',
});

/** Login attempts, per IP (only failed attempts count). */
export const loginLimiter = limiter({
  minutes: 15,
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'محاولات دخول كتير، استنى ربع ساعة وحاول تاني',
});

/** New accounts, per IP. */
export const registerLimiter = limiter({
  minutes: 60,
  limit: 10,
  message: 'تم إنشاء حسابات كتير من نفس الجهاز، حاول بعد ساعة',
});

/** Uploads, per signed-in customer (generous: customers may place many orders at once). */
export const customerUploadLimiter = limiter({
  minutes: 60,
  limit: 60,
  keyGenerator: (req) => `customer:${req.customer._id}`,
  message: 'رفعت ملفات كتير في وقت قصير — استنى شوية وجرب تاني',
});

/** Support messages, per signed-in customer. */
export const supportLimiter = limiter({
  minutes: 15,
  limit: 30,
  keyGenerator: (req) => `support:${req.customer._id}`,
  message: 'بعت رسايل كتير في وقت قصير — استنى شوية، الفريق هيرد عليك',
});
