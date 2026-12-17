import { Router } from 'express';
import { PERMISSIONS as P, foundSchema, photoSearchSchema, photoVectorsSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import * as sorting from './sorting.controller.js';

/** The sorting desk — «مسؤول الفرز» (warehouse:manage). */
const router = Router();

router.use(requirePermission(P.WAREHOUSE_MANAGE));

router.get('/', validate({ query: sorting.deskQuery }), sorting.listDesk);
router.get('/summary', sorting.summary);
router.get('/scan', validate({ query: sorting.scanQuery }), sorting.scan);
router.get('/orders/:id', validate({ params: sorting.orderParams }), sorting.getDeskOrder);
router.put('/orders/:id/found', validate({ params: sorting.orderParams, body: foundSchema }), sorting.setFound);

// search by photo: fingerprints are made on the team's devices, kept and compared here
router.get('/vectors/missing', validate({ query: sorting.missingQuery }), sorting.missingVectors);
router.post('/vectors', validate({ body: photoVectorsSchema }), sorting.storeVectors);
router.post('/search', validate({ body: photoSearchSchema }), sorting.searchByPhoto);

export default router;
