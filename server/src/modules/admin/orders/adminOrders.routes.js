import { Router } from 'express';
import {
  PERMISSIONS as P,
  UPLOAD_LIMITS,
  rejectPaymentSchema,
  sortOrderSchema,
  splitLinkSchema,
  updatePaymentSchema,
  updateStatusSchema,
  verifyPaymentSchema,
} from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import { imagesUpload } from '../../../middlewares/upload.js';
import { idParams } from '../../../core/http.js';
import * as orders from './adminOrders.controller.js';

const router = Router();
const byId = { params: idParams };

router.use(requirePermission(P.ORDERS_READ));

router.get('/', validate({ query: orders.ordersQuery }), orders.listOrders);
router.get('/summary', orders.ordersSummary);
router.get('/:id', validate(byId), orders.getOrder);

router.post(
  '/:id/verify-payment',
  requirePermission(P.PAYMENTS_REVIEW),
  validate({ ...byId, body: verifyPaymentSchema }),
  orders.verifyPayment,
);
router.post(
  '/:id/reject',
  requirePermission(P.PAYMENTS_REVIEW),
  validate({ ...byId, body: rejectPaymentSchema }),
  orders.rejectPayment,
);
router.patch(
  '/:id/payment',
  requirePermission(P.PAYMENTS_REVIEW),
  validate({ ...byId, body: updatePaymentSchema }),
  orders.updatePayment,
);

// A bag link → the products inside it (team only; the customer's links stay as submitted).
router.put(
  '/:id/links/:index/split',
  requirePermission(P.PAYMENTS_REVIEW),
  validate({ params: orders.linkParams, body: splitLinkSchema }),
  orders.splitLink,
);
router.delete('/:id/links/:index/split', requirePermission(P.PAYMENTS_REVIEW), validate({ params: orders.linkParams }), orders.unsplitLink);

// Permission depends on the target status — checked by the order state machine.
router.post('/:id/status', validate({ ...byId, body: updateStatusSchema }), orders.updateStatus);

router.post(
  '/:id/sort',
  requirePermission(P.WAREHOUSE_MANAGE),
  validate(byId),
  imagesUpload('photos', UPLOAD_LIMITS.maxSortingPhotos),
  validate({ body: sortOrderSchema }),
  orders.sortOrder,
);

export default router;
