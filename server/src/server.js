import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDB, disconnectDB } from './config/db.js';
import { runMigrations } from './migrations/index.js';
import { storageStatus } from './services/storage.js';
import { createApp } from './app.js';

try {
  await connectDB();
} catch (err) {
  logger.fatal({ err }, `Could not connect to MongoDB (${env.MONGODB_URI.replace(/\/\/.*@/, '//***@')})`);
  logger.fatal('No local MongoDB? Run "npm run db:local" in another terminal, or set MONGODB_URI to MongoDB Atlas.');
  process.exit(1);
}

// the data changes a new version needs — only where RUN_MIGRATIONS allows it (Vercel by default, never a local copy)
if (env.runMigrations) await runMigrations().catch((err) => logger.error({ err }, 'Could not run the migrations'));

const server = createApp().listen(env.PORT, () => {
  logger.info(`🚀 API ready on http://localhost:${env.PORT}/api (${env.NODE_ENV})`);
});

// Check image uploads once at start-up so a wrong Cloudinary key is visible immediately.
storageStatus({ maxAgeMs: 0 }).then(({ state, detail }) => {
  if (state === 'ok') logger.info(`🖼️  Cloudinary ready (cloud: ${env.CLOUDINARY_CLOUD_NAME})`);
  else if (state === 'disabled') logger.warn('🖼️  Cloudinary is not configured — image uploads are disabled until CLOUDINARY_* keys are set in server/.env');
  else logger.error(`🖼️  Image uploads will FAIL — Cloudinary (${state}): ${detail}`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received — shutting down gracefully`);
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => {
  logger.fatal({ err }, 'Unhandled promise rejection');
  shutdown('unhandledRejection');
});
