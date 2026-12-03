import { Router } from 'express';
import { PERMISSIONS as P } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import * as stats from './stats.controller.js';

const router = Router();

router.get('/overview', requirePermission(P.STATS_READ), validate({ query: stats.statsQuery }), stats.overview);

export default router;
