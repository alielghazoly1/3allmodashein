import { Router } from 'express';
import { PERMISSIONS as P } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import * as shortages from './shortages.controller.js';

/** «النواقص»: its own page, for anyone working in the company (shortages:manage — every role has it). */
const router = Router();

router.use(requirePermission(P.SHORTAGES_MANAGE));
router.get('/', validate({ query: shortages.shortagesQuery }), shortages.listShortages);
router.get('/summary', shortages.shortagesSummary);

export default router;
