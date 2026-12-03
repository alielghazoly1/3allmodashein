import { Router } from 'express';
import { PERMISSIONS as P, createAdminSchema, updateAdminSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import { idParams } from '../../../core/http.js';
import * as team from './team.controller.js';
import { memberStats, memberStatsQuery } from './team.stats.js';

const router = Router();

router.use(requirePermission(P.ADMINS_MANAGE));

router.get('/', team.listTeam);
router.get('/:id/stats', validate({ params: idParams, query: memberStatsQuery }), memberStats);
router.post('/', validate({ body: createAdminSchema }), team.createMember);
router.patch('/:id', validate({ params: idParams, body: updateAdminSchema }), team.updateMember);

export default router;
