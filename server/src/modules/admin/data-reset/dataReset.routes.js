import { Router } from 'express';
import { ACTIVITY, PERMISSIONS as P, authenticatorCodeSchema, dataResetSchema, linkAuthenticatorSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import { authenticatorLimiter } from '../../../middlewares/rateLimit.js';
import { logActivity } from '../../../services/activity.js';
import { logger } from '../../../config/logger.js';
import { assertCode, confirmLink, isLinked, startLink, unlink } from './authenticator.service.js';
import { countTestData, wipeTestData } from './dataReset.service.js';

/** «تصفير بيانات التجربة» — TEMPORARY (how to remove it: packages/shared/src/dataReset.js). The owner only. */
const router = Router();

router.use(requirePermission(P.DATA_RESET));

const sendState = async (req, res) => {
  const [linked, counts] = await Promise.all([isLinked(req.admin), countTestData()]);
  res.json({ linked, counts });
};

router.get('/', sendState);

router.post('/authenticator', authenticatorLimiter, validate({ body: linkAuthenticatorSchema }), async (req, res) => {
  res.set('Cache-Control', 'no-store').json(await startLink(req.admin, req.validated.body.password));
});

router.post('/authenticator/confirm', authenticatorLimiter, validate({ body: authenticatorCodeSchema }), async (req, res) => {
  await confirmLink(req.admin, req.validated.body.code);
  await logActivity(req.admin, ACTIVITY.TWO_FACTOR_ENABLED);
  await sendState(req, res);
});

router.post('/authenticator/unlink', authenticatorLimiter, validate({ body: authenticatorCodeSchema }), async (req, res) => {
  await unlink(req.admin, req.validated.body.code);
  await logActivity(req.admin, ACTIVITY.TWO_FACTOR_DISABLED);
  await sendState(req, res);
});

router.post('/', authenticatorLimiter, validate({ body: dataResetSchema }), async (req, res) => {
  await assertCode(req.admin, req.validated.body.code);
  const deleted = await wipeTestData();
  logger.warn({ admin: String(req.admin._id), deleted }, 'Test data wiped');
  await logActivity(req.admin, ACTIVITY.DATA_RESET, { details: deleted }); // the first line of the new log
  res.json({ deleted });
});

export default router;
