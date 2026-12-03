import { ApiError } from '../core/ApiError.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 10;

/** Removes MongoDB operators ($gt, $where…), dotted paths and prototype-pollution keys. */
function stripDangerousKeys(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > MAX_DEPTH) return;

  if (Array.isArray(value)) {
    value.forEach((item) => stripDangerousKeys(item, depth + 1));
    return;
  }

  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key)) {
      delete value[key];
    } else {
      stripDangerousKeys(value[key], depth + 1);
    }
  }
}

/** NoSQL-injection guard (defence in depth — strict Zod schemas already reject these shapes). */
export function sanitizeBody(req, _res, next) {
  stripDangerousKeys(req.body);
  next();
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF guard: browsers never let another site send a custom header without our
 * CORS approval, so every state-changing request must carry X-Requested-With.
 */
export function requireAjaxHeader(req, _res, next) {
  if (SAFE_METHODS.has(req.method) || req.get('x-requested-with') === 'XMLHttpRequest') return next();
  next(ApiError.forbidden('طلب غير مسموح', 'CSRF_BLOCKED'));
}
