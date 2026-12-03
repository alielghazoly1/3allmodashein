import { Router } from 'express';
import { adminLoginSchema, changePasswordSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { optionalAdmin, requireAdmin } from '../../../middlewares/auth.js';
import { loginLimiter } from '../../../middlewares/rateLimit.js';
import * as auth from './adminAuth.controller.js';

const router = Router();

router.post('/login', loginLimiter, validate({ body: adminLoginSchema }), auth.login);
router.post('/logout', auth.logout);
router.get('/me', optionalAdmin, auth.me);
router.patch('/password', requireAdmin, validate({ body: changePasswordSchema }), auth.changePassword);

export default router;
