import { Router } from 'express';
import { changePasswordSchema, loginSchema, registerSchema } from '@3allmoda/shared';
import { validate } from '../../middlewares/validate.js';
import { optionalCustomer, requireCustomer } from '../../middlewares/auth.js';
import { passwordChangeLimiter, registerLimiter } from '../../middlewares/rateLimit.js';
import { idParams } from '../../core/http.js';
import * as auth from './auth.controller.js';

const router = Router();

router.post('/register', registerLimiter, validate({ body: registerSchema }), auth.register);
router.post('/login', validate({ body: loginSchema }), auth.login); // guarded per account + network (core/loginGuard.js)
router.post('/logout', auth.logout);
router.get('/me', optionalCustomer, auth.me);
router.patch('/password', requireCustomer, passwordChangeLimiter, validate({ body: changePasswordSchema }), auth.changePassword);

// «الأجهزة المسجّل منها»
router.get('/sessions', requireCustomer, auth.sessions.list);
router.delete('/sessions/others', requireCustomer, auth.sessions.revokeOthers);
router.delete('/sessions/:id', requireCustomer, validate({ params: idParams }), auth.sessions.revoke);

export default router;
