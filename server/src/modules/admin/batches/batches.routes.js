import { Router } from 'express';
import {
  PERMISSIONS as P,
  addTrackingsSchema,
  batchArrivalSchema,
  batchOrdersSchema,
  batchTrackingSchema,
  createBatchSchema,
  updateBatchSchema,
} from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requireAnyPermission, requirePermission } from '../../../middlewares/auth.js';
import { idParams } from '../../../core/http.js';
import * as batches from './batches.controller.js';

/**
 * GSH: seen by whoever works with the bags (buying, tracking, Saudi Arabia, the warehouse); made and kept by the GSH
 * team, tracked by the tracking team, received in Saudi Arabia, then by the warehouse — each step its own permission,
 * so a member does one of them or several. Moving orders is also checked by the order state machine.
 */
const router = Router();
const byId = { params: idParams };

router.use(requirePermission(P.BATCHES_READ));

router.get('/', validate({ query: batches.batchesQuery }), batches.listBatches);
router.get('/summary', batches.batchesSummary);
router.get('/:id', validate(byId), batches.getBatch);

router.post('/', requirePermission(P.BATCHES_MANAGE), validate({ body: createBatchSchema }), batches.createBatch);
router.put('/:id', requirePermission(P.BATCHES_MANAGE), validate({ ...byId, body: updateBatchSchema }), batches.updateBatch);
router.delete('/:id', requirePermission(P.BATCHES_MANAGE), validate(byId), batches.deleteBatch);

router.post('/:id/orders', requirePermission(P.BATCHES_MANAGE), validate({ ...byId, body: batchOrdersSchema }), batches.addOrders);
router.delete('/:id/orders/:orderId', requirePermission(P.BATCHES_MANAGE), validate({ params: batches.orderParams }), batches.removeOrder);

// the gift cards a GSH was paid with, readable: whoever sees GSH money — each time in the log
router.post('/:id/cards', requireAnyPermission(P.BATCHES_MANAGE, P.FINANCE_READ), validate(byId), batches.revealCards);

const byTracking = { params: batches.trackingParams };
router.post('/:id/trackings', requirePermission(P.TRACKING_MANAGE), validate({ ...byId, body: addTrackingsSchema }), batches.addTrackings);
router.put('/:id/trackings/:trackingId', requirePermission(P.TRACKING_MANAGE), validate({ ...byTracking, body: batchTrackingSchema }), batches.updateTracking);
router.delete('/:id/trackings/:trackingId', requirePermission(P.TRACKING_MANAGE), validate(byTracking), batches.removeTracking);
router.post('/:id/saudi', requirePermission(P.SAUDI_RECEIVE), validate(byId), batches.markInSaudi);
router.post('/:id/arrive', requirePermission(P.WAREHOUSE_MANAGE), validate({ ...byId, body: batchArrivalSchema }), batches.markArrived);

export default router;
