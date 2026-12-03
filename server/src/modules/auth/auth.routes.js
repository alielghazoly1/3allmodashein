import { Router } from 'express';
import { changePasswordSchema, loginSchema, registerSchema } from '@3allmoda/shared';
import { validate } from '../../middlewares/validate.js';
import { optionalCustomer, requireCustomer } from '../../middlewares/auth.js';
import { loginLimiter, registerLimiter } from '../../middlewares/rateLimit.js';
import * as auth from './auth.controller.js';

const router = Router();

router.post('/register', registerLimiter, validate({ body: registerSchema }), auth.register);
router.post('/login', loginLimiter, validate({ body: loginSchema }), auth.login);
router.post('/logout', auth.logout);
router.get('/me', optionalCustomer, auth.me);
router.patch('/password', requireCustomer, validate({ body: changePasswordSchema }), auth.changePassword);

export default router;
