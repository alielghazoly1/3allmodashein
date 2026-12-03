import { toast } from 'sonner';

/** Short titles for the error codes the API returns. */
const TITLES = {
  VALIDATION_ERROR: 'راجع البيانات',
  INVALID_CREDENTIALS: 'بيانات الدخول غلط',
  ACCOUNT_LOCKED: 'الدخول متوقف مؤقتاً',
  TOO_MANY_ATTEMPTS: 'محاولات غلط كتير',
  ACCOUNT_DISABLED: 'الحساب موقوف',
  SESSION_EXPIRED: 'الجلسة انتهت',
  RATE_LIMITED: 'استنى شوية',
  PENDING_LIMIT: 'عندك طلبات كتير بتتراجع',
  TOO_MANY_TICKETS: 'عندك محادثات مفتوحة كتير',
  UPLOAD_MISCONFIGURED: 'رفع الصور واقف مؤقتاً',
  UPLOAD_DISABLED: 'رفع الصور واقف مؤقتاً',
  UPLOAD_UNREACHABLE: 'خدمة الصور مش بترد',
  UPLOAD_BUSY: 'ضغط على خدمة الصور',
  UPLOAD_FAILED: 'الصورة مترفعتش',
  UNSUPPORTED_FILE: 'الملف ده مش مقبول',
  FILE_TOO_LARGE: 'الصورة كبيرة',
  EMPTY_FILE: 'الملف فاضي',
  FILE_REQUIRED: 'ناقص صورة',
  DB_UNAVAILABLE: 'السيستم مش متاح لحظياً',
  DUPLICATE: 'موجود قبل كده',
  CONFLICT: 'في تعارض',
  NOT_FOUND: 'مش موجود',
  FORBIDDEN: 'مش مسموح',
  INTERNAL_ERROR: 'حصلت مشكلة عندنا',
};

/** Codes where talking to a human is the real solution. */
const SUPPORT_CODES = new Set(['ACCOUNT_DISABLED', 'ACCOUNT_LOCKED', 'TOO_MANY_ATTEMPTS', 'PENDING_LIMIT', 'UPLOAD_MISCONFIGURED', 'UPLOAD_DISABLED']);

/**
 * Turns ANY failure into something a customer understands:
 * no internet, our server down, a third-party service down, a bad file, a validation problem…
 * → { code, title, message, requestId, tone, retryable, needsSupport, fields }
 */
export function getErrorDetails(error) {
  if (!error) return null;

  // Errors raised in the browser itself (e.g. "the photo is still too big")
  if (error instanceof Error) {
    return { code: 'CLIENT', title: 'مقدرناش نكمل', message: error.message, tone: 'warning', retryable: false, needsSupport: false, fields: [] };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      code: 'OFFLINE',
      title: 'مفيش إنترنت',
      message: 'إنت مش متصل بالإنترنت دلوقتي — اتأكد من الاتصال وجرب تاني.',
      tone: 'warning',
      retryable: true,
      needsSupport: false,
      fields: [],
    };
  }
  if (error.status === 'FETCH_ERROR') {
    return {
      code: 'SERVER_UNREACHABLE',
      title: 'مش قادرين نوصل للسيرفر',
      message: 'السيرفر مش بيرد دلوقتي — جرب كمان دقيقة، ولو المشكلة فضلت كلم خدمة العملاء.',
      tone: 'danger',
      retryable: true,
      needsSupport: true,
      fields: [],
    };
  }
  if (error.status === 'TIMEOUT_ERROR') {
    return {
      code: 'TIMEOUT',
      title: 'العملية أخدت وقت طويل',
      message: 'النت بطيء أو السيرفر مشغول — جرب تاني.',
      tone: 'warning',
      retryable: true,
      needsSupport: false,
      fields: [],
    };
  }

  const httpStatus = typeof error.status === 'number' ? error.status : error.originalStatus;
  const data = error.data && typeof error.data === 'object' ? error.data : null;

  // Rejected by the hosting before reaching our server (Vercel: 4.5 MB per request)
  if (!data?.message && httpStatus === 413) {
    return {
      code: 'PAYLOAD_TOO_LARGE',
      title: 'الملفات كبيرة على مرة واحدة',
      message: 'الصور أو الفويس اللي بتبعتهم مع بعض حجمهم كبير — ابعت صور أقل في المرة الواحدة (مثلاً 4 ثم الباقي).',
      tone: 'warning',
      retryable: false,
      needsSupport: false,
      httpStatus,
      fields: [],
    };
  }

  // Not our JSON (proxy error page, server crashed, wrong address…)
  if (!data?.message) {
    const serverDown = !httpStatus || httpStatus >= 500;
    return {
      code: serverDown ? 'SERVER_DOWN' : 'UNKNOWN',
      title: serverDown ? 'السيرفر مش متاح' : 'حصلت مشكلة',
      message: serverDown
        ? 'في مشكلة مؤقتة في السيرفر — جرب كمان شوية، ولو فضلت كلم خدمة العملاء.'
        : `حصلت مشكلة غير متوقعة (${httpStatus}) — جرب تاني.`,
      tone: 'danger',
      retryable: true,
      needsSupport: true,
      httpStatus,
      fields: [],
    };
  }

  const code = data.code ?? 'ERROR';
  return {
    code,
    httpStatus,
    title: TITLES[code] ?? (httpStatus >= 500 ? 'حصلت مشكلة عندنا' : 'مقدرناش نكمل'),
    message: data.message,
    requestId: data.requestId ?? null,
    fields: data.errors ?? [],
    tone: httpStatus >= 500 ? 'danger' : 'warning',
    retryable: httpStatus >= 500 || httpStatus === 429 || httpStatus === 408,
    needsSupport: httpStatus >= 500 || SUPPORT_CODES.has(code),
  };
}

export function getErrorMessage(error, fallback = 'حصلت مشكلة، حاول تاني') {
  return getErrorDetails(error)?.message ?? fallback;
}

/** Toast: short title + full explanation + reference number. */
export function notifyError(error) {
  const details = getErrorDetails(error);
  if (!details) return;
  toast.error(details.title, {
    description: [details.message, details.requestId && `رقم المرجع: ${details.requestId}`].filter(Boolean).join(' — '),
  });
}

/**
 * Copies field errors returned by the API ({ errors: [{ field, message }] }) into
 * react-hook-form so they show under the right input. Returns true if any matched.
 */
export function applyServerErrors(error, setError, fields, mapField = (field) => field) {
  let applied = false;
  for (const { field, message } of error?.data?.errors ?? []) {
    const name = field && mapField(field);
    if (!name || (fields && !fields.includes(name))) continue;
    setError(name, { type: 'server', message });
    applied = true;
  }
  return applied;
}
