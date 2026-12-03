import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

// Unknown fields in query filters are dropped instead of being passed to MongoDB.
mongoose.set('strictQuery', true);
// If the database is unreachable, fail fast (→ clear "database unavailable" message) instead of hanging.
mongoose.set('bufferTimeoutMS', 5000);

let watching = false;

export async function connectDB(uri = env.MONGODB_URI) {
  if (!watching) {
    // once per process, even if connecting has to be retried (serverless: api/index.js)
    watching = true;
    mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
    mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: env.MONGODB_MAX_POOL });
  logger.info(`MongoDB connected → ${mongoose.connection.host}/${mongoose.connection.name}`);
}

export function disconnectDB() {
  return mongoose.disconnect();
}
