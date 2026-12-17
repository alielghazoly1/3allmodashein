import { Router } from 'express';
import { PERMISSIONS as P } from '@3allmoda/shared';
import { requireAdmin, requirePermission } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import authRoutes from './auth/adminAuth.routes.js';
import orderRoutes from './orders/adminOrders.routes.js';
import customerRoutes from './customers/customers.routes.js';
import supportRoutes from './support/adminSupport.routes.js';
import teamRoutes from './team/team.routes.js';
import statsRoutes from './stats/stats.routes.js';
import settingsRoutes from './settings/settings.routes.js';
import activityRoutes from './activity/activity.routes.js';
import batchRoutes from './batches/batches.routes.js';
import sortingRoutes from './sorting/sorting.routes.js';
import shortageRoutes from './shortages/shortages.routes.js';
import sheinRoutes from './shein/shein.routes.js';
import dataResetRoutes from './data-reset/dataReset.routes.js';
import { globalSearch, globalSearchQuery } from './search/search.controller.js';
import { systemStatus } from './system/system.controller.js';

const router = Router();

router.use('/auth', authRoutes);

// Everything below requires a signed-in admin; each module then checks permissions.
router.use(requireAdmin);
router.get('/search', requirePermission(P.ORDERS_READ, P.CUSTOMERS_READ), validate({ query: globalSearchQuery }), globalSearch);
router.get('/system', systemStatus);
router.use('/orders', orderRoutes);
router.use('/batches', batchRoutes); // GSH: paid orders bought on SHEIN together, then one bag (tracking, arrival)
router.use('/sorting', sortingRoutes); // the sorting desk: the customers' photos of what is in our warehouse
router.use('/shortages', shortageRoutes); // «النواقص»: the orders with something missing — the whole team
router.use('/customers', customerRoutes);
router.use('/support', supportRoutes);
router.use('/team', teamRoutes);
router.use('/stats', statsRoutes);
router.use('/settings', settingsRoutes); // owner: support WhatsApp number, auto-reply…
router.use('/activity', activityRoutes); // owner: who did what
router.use('/shein', sheinRoutes); // «تسعير شي إن»: a SHEIN product / bag link → its sizes and prices in pounds
router.use('/data-reset', dataResetRoutes); // TEMPORARY — the owner wipes the test data (Google Authenticator)

export default router;
