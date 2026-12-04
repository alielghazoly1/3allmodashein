import { Router } from 'express';
import { presenceBeatSchema } from '@3allmoda/shared';
import { validate } from '../../middlewares/validate.js';
import { requireCustomer } from '../../middlewares/auth.js';
import { presenceLimiter } from '../../middlewares/rateLimit.js';
import { recordBeat } from '../../services/presence.js';

const router = Router();

/**
 * The customer's page: «I'm here» every couple of minutes while it's on screen and in use, «away» when it's hidden,
 * idle or closed (services/presence.js). Answers 204 — the page never waits for it.
 */
router.post('/', requireCustomer, presenceLimiter, validate({ body: presenceBeatSchema }), async (req, res) => {
  await recordBeat(req, req.validated.body);
  res.status(204).end();
});

export default router;
