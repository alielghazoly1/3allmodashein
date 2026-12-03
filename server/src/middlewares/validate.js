import { ApiError } from '../core/ApiError.js';

/**
 * Validates and cleans request data with Zod schemas.
 * Only the parsed result (unknown keys rejected, values normalized) reaches the
 * controllers, through `req.validated.{params,query,body}`.
 *
 *   router.post('/', validate({ body: schema }), controller)
 */
export const validate = (schemas) => (req, _res, next) => {
  req.validated ??= {};

  for (const part of ['params', 'query', 'body']) {
    const schema = schemas[part];
    if (!schema) continue;

    const result = schema.safeParse(req[part] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      throw ApiError.unprocessable(details[0]?.message, details);
    }
    req.validated[part] = result.data;
  }

  next();
};
