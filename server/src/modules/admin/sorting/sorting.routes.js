import { Router } from 'express';
import { PERMISSIONS as P, foundSchema } from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import { imageUpload } from '../../../middlewares/upload.js';
import { photoSearchLimiter } from '../../../middlewares/rateLimit.js';
import * as sorting from './sorting.controller.js';

/** The sorting desk — «مسؤول الفرز» (warehouse:manage). */
const router = Router();

router.use(requirePermission(P.WAREHOUSE_MANAGE));

router.get('/', validate({ query: sorting.deskQuery }), sorting.listDesk);
router.get('/summary', sorting.summary);
router.get('/scan', validate({ query: sorting.scanQuery }), sorting.scan);
router.get('/orders/:id', validate({ params: sorting.orderParams }), sorting.getDeskOrder);
router.put('/orders/:id/found', validate({ params: sorting.orderParams, body: foundSchema }), sorting.setFound);

// search by photo — on Vercel everything under /visual runs in its own function (api/visual.js)
router.get('/visual/ready', sorting.visualReady);
router.post('/visual/prepare', sorting.preparePhotos);
router.post('/visual/search', photoSearchLimiter, ...imageUpload('piece', { message: 'صوّر القطعة الأول' }), sorting.searchByPhoto);

export default router;
