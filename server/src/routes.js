import { Router } from 'express';
import mongoose from 'mongoose';
import { storageStatus } from './services/storage.js';
import { getSettings } from './services/settings.js';
import authRoutes from './modules/auth/auth.routes.js';
import orderRoutes from './modules/orders/orders.routes.js';
import supportRoutes from './modules/support/support.routes.js';
import presenceRoutes from './modules/presence/presence.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';

export const apiRouter = Router();

/** For uptime monitors: 200 when the database is reachable, 503 otherwise. */
apiRouter.get('/health', async (_req, res) => {
  const db = mongoose.connection.readyState === 1 ? 'up' : 'down';
  const uploads = (await storageStatus()).state;
  res.status(db === 'up' ? 200 : 503).json({
    status: db === 'up' && uploads === 'ok' ? 'ok' : 'degraded',
    db,
    uploads,
    time: new Date().toISOString(),
  });
});

/** Public settings the websites need (support contacts set by the owner, whether uploads work right now). */
apiRouter.get('/config', async (_req, res) => {
  const [storage, settings] = await Promise.all([storageStatus(), getSettings()]);
  res.json({
    support: { whatsapp: settings.supportWhatsapp, instagram: settings.supportInstagram },
    uploads: { available: storage.state === 'ok' || storage.state === 'unknown' || storage.state === 'unreachable' },
  });
});

apiRouter.use('/auth', authRoutes); // customer accounts
apiRouter.use('/orders', orderRoutes); // customer orders
apiRouter.use('/support', supportRoutes); // customer ↔ team messages
apiRouter.use('/presence', presenceRoutes); // «online now» and visits of signed-in customers
apiRouter.use('/admin', adminRoutes); // dashboard
