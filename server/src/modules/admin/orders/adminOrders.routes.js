import { Router } from 'express';
import {
  PERMISSIONS as P,
  PRODUCTS_EDIT_PERMISSIONS,
  UPLOAD_LIMITS,
  bulkStatusSchema,
  orderPricingSchema,
  orderProductsSchema,
  rejectPaymentSchema,
  requestImageLinkSchema,
  splitConfirmSchema,
  shipmentInfoSchema,
  shortageResolveSchema,
  shortageSchema,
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
// the riyal rates to offer while confirming a payment
router.get('/sar-rates', requireAnyPermission(...PRODUCTS_EDIT_PERMISSIONS), orders.sarRates);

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

// The order's price in riyals and its riyal rate — by whoever splits it (the payment reviewer writes the amount only).
router.put('/:id/pricing', requireAnyPermission(...PRODUCTS_EDIT_PERMISSIONS), validate({ ...byId, body: orderPricingSchema }), orders.setPricing);

// «تأكيد التقسيم»: its own step, by whoever splits (apart from confirming the money) — and taken back.
router.post(
  '/:id/split/confirm',
  requireAnyPermission(...PRODUCTS_EDIT_PERMISSIONS),
  validate({ ...byId, body: splitConfirmSchema }),
  orders.confirmOrderSplit,
);
router.delete('/:id/split/confirm', requireAnyPermission(...PRODUCTS_EDIT_PERMISSIONS), validate(byId), orders.unconfirmOrderSplit);

// A customer's photo tied to the SHEIN link of the product it shows (whoever splits the order into products).
router.patch(
  '/:id/request-images/:ref',
  requireAnyPermission(...PRODUCTS_EDIT_PERMISSIONS),
  validate({ params: orders.imageParams, body: requestImageLinkSchema }),
  orders.linkImage,
);

// «النواقص» (team only): the sorting team writes them; it, or whoever reviews payments (a refund), settles them.
router.post('/:id/shortages', requirePermission(P.WAREHOUSE_MANAGE), validate({ ...byId, body: shortageSchema }), orders.createShortage);
router.patch(
  '/:id/shortages/:shortageId',
  requireAnyPermission(P.WAREHOUSE_MANAGE, P.PAYMENTS_REVIEW),
  validate({ params: orders.shortageParams, body: shortageResolveSchema }),
  orders.updateShortage,
);
router.delete('/:id/shortages/:shortageId', requirePermission(P.WAREHOUSE_MANAGE), validate({ params: orders.shortageParams }), orders.deleteShortage);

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
