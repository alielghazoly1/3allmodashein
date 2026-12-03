import { Router } from 'express';
import { PERMISSIONS as P, settingsSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import * as settings from './settings.controller.js';

const router = Router();

router.use(requirePermission(P.SETTINGS_MANAGE));

router.get('/', settings.readSettings);
router.patch('/', validate({ body: settingsSchema }), settings.saveSettings);

export default router;
