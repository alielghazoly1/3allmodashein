import { Router } from 'express';
import { PERMISSIONS as P } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import * as activity from './activity.controller.js';

const router = Router();

router.use(requirePermission(P.ACTIVITY_READ));

router.get('/', validate({ query: activity.activityQuery }), activity.listActivity);

export default router;
