import mongoose from 'mongoose';
import multer from 'multer';
import { UPLOAD_LIMITS } from '@3allmoda/shared';
import { ApiError } from '../core/ApiError.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

const DUPLICATE_MESSAGES = {
  phone: 'رقم الموبايل ده متسجل قبل كده',
  username: 'اسم المستخدم ده مستخدم بالفعل',
  number: 'رقم الـ GSH ده متسجل قبل كده — افتحه من صفحة GSH وضيف عليه',
  numbers: 'رقم من أرقام الـ GSH دي متسجل قبل كده في GSH تانية — دوّر عليه من صفحة GSH',
};

const MULTER_ERRORS = {
  LIMIT_FILE_SIZE: [413, `حجم الصورة أكبر من ${UPLOAD_LIMITS.maxImageSizeMB} ميجا — اختار صورة أصغر أو خد سكرين شوت`, 'FILE_TOO_LARGE'],
  LIMIT_FILE_COUNT: [400, 'عدد الصور أكبر من المسموح', 'TOO_MANY_FILES'],
  LIMIT_UNEXPECTED_FILE: [400, 'ملف غير متوقع في الطلب', 'BAD_REQUEST'],
  LIMIT_FIELD_VALUE: [413, 'البيانات المرسلة كبيرة جداً', 'PAYLOAD_TOO_LARGE'],
  LIMIT_PART_COUNT: [413, 'البيانات المرسلة كبيرة جداً', 'PAYLOAD_TOO_LARGE'],
};

/** MongoDB unreachable (Atlas down, wrong IP whitelist, no internet on the server…). */
const DB_ERROR_NAMES = new Set([
  'MongooseServerSelectionError',
  'MongoServerSelectionError',
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoNotConnectedError',
  'MongoTopologyClosedError',
]);
const isDatabaseDown = (err) => DB_ERROR_NAMES.has(err?.name) || /buffering timed out|connection .* closed/i.test(err?.message ?? '');

function toApiError(err) {
  if (err instanceof ApiError) return err;

  if (err instanceof multer.MulterError) {
    const [status, message, code] = MULTER_ERRORS[err.code] ?? [400, 'مشكلة في رفع الملف', 'UPLOAD_ERROR'];
    return new ApiError(status, message, undefined, code);
  }
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern ?? {})[0];
    const message = DUPLICATE_MESSAGES[field] ?? 'البيانات دي موجودة بالفعل';
    return ApiError.conflict(message, field ? [{ field, message }] : undefined, 'DUPLICATE');
  }
  if (isDatabaseDown(err)) {
    return ApiError.unavailable('السيستم مش قادر يوصل لقاعدة البيانات دلوقتي — جرب كمان دقيقة', 'DB_UNAVAILABLE');
  }
  if (err instanceof mongoose.Error.CastError) return ApiError.badRequest('معرّف غير صالح', undefined, 'INVALID_ID');
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return ApiError.unprocessable('البيانات المدخلة غير صحيحة', details);
  }
  if (err?.type === 'entity.parse.failed') return ApiError.badRequest('صيغة البيانات غير صحيحة', undefined, 'MALFORMED_JSON');
  if (err?.type === 'entity.too.large') return new ApiError(413, 'البيانات المرسلة كبيرة جداً', undefined, 'PAYLOAD_TOO_LARGE');

  return null;
}

export function notFound(_req, _res, next) {
  next(ApiError.notFound('المسار ده مش موجود'));
}

/**
 * Every error answer has the same shape:
 *   { message, code, requestId, errors? }
 * `requestId` is shown to the customer as "رقم المرجع" so the team can find the exact log line.
 */
// Express recognizes error handlers by their 4 arguments.
export function errorHandler(err, req, res, _next) {
  const apiError = toApiError(err);
  const log = req.log ?? logger;

  if (!apiError) {
    log.error({ err, requestId: req.id }, 'Unhandled error');
    return res.status(500).json({
      message: 'حصلت مشكلة غير متوقعة عندنا — جرب تاني، ولو فضلت ابعت رقم المرجع لخدمة العملاء',
      code: 'INTERNAL_ERROR',
      requestId: req.id,
      ...(!env.isProd && { debug: err?.message }),
    });
  }

  if (apiError.status >= 500) log.error({ err, requestId: req.id, code: apiError.code }, apiError.message);

  res.status(apiError.status).json({
    message: apiError.message,
    code: apiError.code,
    requestId: req.id,
    ...(apiError.details && { errors: apiError.details }),
  });
}
