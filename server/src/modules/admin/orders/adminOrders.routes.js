import { Router } from 'express';
import {
  PERMISSIONS as P,
  PRODUCTS_EDIT_PERMISSIONS,
  UPLOAD_LIMITS,
  bulkStatusSchema,
  orderProductsSchema,
  rejectPaymentSchema,
  shipmentInfoSchema,
  sortOrderSchema,
  updatePaymentSchema,
  updateStatusSchema,
  verifyPaymentSchema,
} from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requireAnyPermission, requirePermission } from '../../../middlewares/auth.js';
import { imageUpload, imagesUpload } from '../../../middlewares/upload.js';
import { staffUploadLimiter } from '../../../middlewares/rateLimit.js';
import { idParams } from '../../../core/http.js';
import * as orders from './adminOrders.controller.js';

const router = Router();
const byId = { params: idParams };

router.use(requirePermission(P.ORDERS_READ));

router.get('/', validate({ query: orders.ordersQuery }), orders.listOrders);
router.get('/summary', orders.ordersSummary);

// Many orders, one step (permission depends on the step — checked by the order state machine).
router.post('/bulk/status', validate({ body: bulkStatusSchema }), orders.bulkUpdateStatus);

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

// What to buy: links, photos and notes, prepared by the team (team only — the customer keeps seeing what they sent).
router.put(
  '/:id/products',
  requireAnyPermission(...PRODUCTS_EDIT_PERMISSIONS),
  validate({ ...byId, body: orderProductsSchema }),
  orders.updateProducts,
);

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

// The waybill photo (بوليصة الشحن) — the customer sees it once the order ships.
router.put(
  '/:id/waybill',
  requirePermission(P.SHIPPING_MANAGE),
  validate(byId),
  staffUploadLimiter,
  imageUpload('waybill', { message: 'ارفع صورة البوليصة' }),
  orders.setWaybill,
);
router.delete('/:id/waybill', requirePermission(P.SHIPPING_MANAGE), validate(byId), orders.removeWaybill);
// the courier's number / a note of the shipping team (team only)
router.patch('/:id/shipment', requirePermission(P.SHIPPING_MANAGE), validate({ ...byId, body: shipmentInfoSchema }), orders.updateShipment);

export default router;
