import { randomBytes } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { apiRouter } from './routes.js';
import { requireAjaxHeader, sanitizeBody } from './middlewares/security.js';
import { apiLimiter } from './middlewares/rateLimit.js';
import { errorHandler, notFound } from './middlewares/error.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY); // real client IPs behind Nginx / Render / Railway…
  app.set('query parser', 'simple'); // no nested objects in query strings

  // Every request gets a short reference (shown to customers as "رقم المرجع" and written in the logs).
  app.use((req, res, next) => {
    req.id = randomBytes(5).toString('hex').toUpperCase();
    res.set('X-Request-Id', req.id);
    next();
  });

  app.use(helmet()); // secure HTTP headers
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-Requested-With'],
      exposedHeaders: ['X-Request-Id', 'Date'], // Date: the dashboard keeps its clock in step with the server's
      maxAge: 600,
    }),
  );
  if (!env.isTest) {
    app.use(
      pinoHttp({
        logger,
        genReqId: (req) => req.id,
        autoLogging: { ignore: (req) => req.url === '/api/health' },
      }),
    );
  }

  app.use(express.json({ limit: '20kb' }));
  app.use(cookieParser());
  app.use(sanitizeBody);
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // personal data must never be cached by proxies
    next();
  });

  app.use('/api', apiLimiter, requireAjaxHeader, apiRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
