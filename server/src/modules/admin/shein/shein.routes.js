import { Router } from 'express';
import { PERMISSIONS as P, sarRateSchema, sheinApiKeySchema, sheinLookupSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import { sheinLookupLimiter } from '../../../middlewares/rateLimit.js';
import * as shein from './shein.controller.js';

/**
 * «تسعير شي إن» (services/shein): paste a SHEIN product or bag link from the Saudi store → its products, sizes and
 * riyal prices; the page shows them in pounds at the owner's rate. A reading may take minutes the first time, so it
 * runs in the background and the page asks for it (/jobs/:id). Starting one may cost a call of the monthly plan →
 * each member is limited (sheinLookupLimiter); asking where it is costs nothing. Only the owner changes the rate and
 * the provider's key (saved encrypted, never sent back).
 */
const router = Router();

router.use(requirePermission(P.SHEIN_LOOKUP));

router.get('/', shein.status);
router.post('/lookup', sheinLookupLimiter, validate({ body: sheinLookupSchema }), shein.lookup);
router.post('/products/:goodsId', sheinLookupLimiter, validate({ params: shein.goodsParams, body: shein.freshBody }), shein.product);
router.get('/jobs/:id', validate({ params: shein.jobParams }), shein.job);
router.patch('/rate', requirePermission(P.SETTINGS_MANAGE), validate({ body: sarRateSchema }), shein.setRate);
router.patch('/keys/:provider', requirePermission(P.SETTINGS_MANAGE), validate({ params: shein.providerParams, body: sheinApiKeySchema }), shein.setKey);
router.delete('/keys/:provider', requirePermission(P.SETTINGS_MANAGE), validate({ params: shein.providerParams }), shein.removeKey);

export default router;
