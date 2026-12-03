import { Router } from 'express';
import { adminLoginSchema, changePasswordSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { optionalAdmin, requireAdmin } from '../../../middlewares/auth.js';
import { passwordChangeLimiter } from '../../../middlewares/rateLimit.js';
import { idParams } from '../../../core/http.js';
import * as auth from './adminAuth.controller.js';

const router = Router();

router.post('/login', validate({ body: adminLoginSchema }), auth.login); // guarded per account + network (core/loginGuard.js)
router.post('/logout', auth.logout);
router.get('/me', optionalAdmin, auth.me);
router.patch('/password', requireAdmin, passwordChangeLimiter, validate({ body: changePasswordSchema }), auth.changePassword);

// «الأجهزة المسجّل منها»
router.get('/sessions', requireAdmin, auth.sessions.list);
router.delete('/sessions/others', requireAdmin, auth.sessions.revokeOthers);
router.delete('/sessions/:id', requireAdmin, validate({ params: idParams }), auth.sessions.revoke);

export default router;
