/**
 * Vercel: the whole Express API as one serverless function.
 * vercel.json sends every /api/* request here, and Express still sees the original URL (/api/admin/orders…),
 * so the routes are exactly the same as on a normal server (server/src/server.js).
 */
import { createApp } from '../server/src/app.js';
import { connectDB } from '../server/src/config/db.js';
import { env } from '../server/src/config/env.js';
import { logger } from '../server/src/config/logger.js';
import { runMigrations } from '../server/src/migrations/index.js';

const app = createApp();

/** The data changes a new version needs (server/src/migrations) — once per database; a failure never stops the API. */
const migrate = () => (env.runMigrations ? runMigrations().catch((err) => logger.error({ err }, 'Could not run the migrations')) : undefined);

// One connection per instance, reused by every request it serves (never one per request).
let connecting;
function ensureDatabase() {
  connecting ??= connectDB()
    .then(migrate)
    .catch((err) => {
      connecting = undefined; // the next request tries again
      throw err;
    });
  return connecting;
}

export default async function handler(req, res) {
  try {
    await ensureDatabase();
  } catch (err) {
    logger.error({ err }, 'Could not connect to MongoDB');
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ message: 'السيستم مش قادر يوصل لقاعدة البيانات دلوقتي — جرب كمان دقيقة', code: 'DB_UNAVAILABLE' }));
    return;
  }
  return app(req, res);
}
