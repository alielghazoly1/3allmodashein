const DEFAULT_CODES = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'FILE_TOO_LARGE',
  422: 'VALIDATION_ERROR',
  429: 'RATE_LIMITED',
  500: 'INTERNAL_ERROR',
  502: 'UPSTREAM_ERROR',
  503: 'SERVICE_UNAVAILABLE',
};

/**
 * An error that is safe to show to the user.
 *   status  — HTTP status
 *   message — Arabic, written for the customer / team member
 *   details — [{ field, message }] so forms can highlight the exact input
 *   code    — stable machine-readable code (the apps use it to decide what to show)
 */
export class ApiError extends Error {
  constructor(status, message, details, code = DEFAULT_CODES[status] ?? 'ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.code = code;
  }

  static badRequest(message = 'طلب غير صالح', details, code) {
    return new ApiError(400, message, details, code);
  }

  static unauthorized(message = 'لازم تسجل دخول الأول', code) {
    return new ApiError(401, message, undefined, code);
  }

  static forbidden(message = 'مش مسموح لك تعمل العملية دي', code) {
    return new ApiError(403, message, undefined, code);
  }

  static notFound(message = 'العنصر ده مش موجود') {
    return new ApiError(404, message);
  }

  static conflict(message, details, code) {
    return new ApiError(409, message, details, code);
  }

  static unprocessable(message = 'البيانات المدخلة غير صحيحة', details) {
    return new ApiError(422, message, details);
  }

  static tooMany(message = 'محاولات كتير، حاول تاني بعد شوية', code) {
    return new ApiError(429, message, undefined, code);
  }

  static unavailable(message = 'الخدمة مش متاحة دلوقتي، حاول تاني بعد شوية', code) {
    return new ApiError(503, message, undefined, code);
  }
}
