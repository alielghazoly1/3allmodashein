import { Router } from 'express';
import {
  PERMISSIONS as P,
  UPLOAD_LIMITS,
  ORDER_EDIT,
  bulkStatusSchema,
  depositPlansSchema,
  orderPricingSchema,
  rejectPaymentSchema,
  shipmentInfoSchema,
  shortageResolveSchema,
  shortageSchema,
  sortOrderSchema,
  teamEditRequestSchema,
  updatePaymentSchema,
  updateStatusSchema,
  verifyPaymentSchema,
} from '@3allmoda/shared';
import { validate } from '../../../middlewares/validate.js';
import { requirePermission } from '../../../middlewares/auth.js';
import { imageUpload, imagesUpload } from '../../../middlewares/upload.js';
import { staffUploadLimiter } from '../../../middlewares/rateLimit.js';
import { idParams } from '../../../core/http.js';
import * as orders from './adminOrders.controller.js';

const router = Router();
const byId = { params: idParams };

router.use(requirePermission(P.ORDERS_READ));

router.get('/', validate({ query: orders.ordersQuery }), orders.listOrders);
router.get('/summary', orders.ordersSummary);
router.get('/shipping-summary', requirePermission(P.SHIPPING_MANAGE), validate({ query: orders.shippingSummaryQuery }), orders.shippingSummary);
// the riyal rates to offer while pricing an order, and «خطط الديبوزيت» («مسؤول التسعير» writes them)
router.get('/sar-rates', requirePermission(P.ORDERS_PRICE), orders.sarRates);
router.put('/deposit-plans', requirePermission(P.ORDERS_PRICE), validate({ body: depositPlansSchema }), orders.setDepositPlans);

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

// «التسعير»: the order's price in riyals, its riyal rate and how many products — «مسؤول التسعير» (the payment reviewer
// writes the amount only). Saved, the order can be bought.
router.put('/:id/pricing', requirePermission(P.ORDERS_PRICE), validate({ ...byId, body: orderPricingSchema }), orders.setPricing);

// what the customer asked for, changed by the team (orders:edit — given to a member on its own): links, words, photos
router.put(
  '/:id/request',
  requirePermission(P.ORDERS_EDIT),
  validate(byId),
  staffUploadLimiter,
  imagesUpload('images', ORDER_EDIT.maxNewImages),
  validate({ body: teamEditRequestSchema }),
  orders.editRequest,
);
router.post('/:id/request/edits/:editId/revert', requirePermission(P.ORDERS_EDIT), validate({ params: orders.editParams }), orders.revertEdit);

// «النواقص» (team only): anyone working in the company writes, settles or reopens them; a mistake is deleted by
// whoever wrote it, or the owner (checked by the service)
router.post('/:id/shortages', requirePermission(P.SHORTAGES_MANAGE), validate({ ...byId, body: shortageSchema }), orders.createShortage);
router.patch(
  '/:id/shortages/:shortageId',
  requirePermission(P.SHORTAGES_MANAGE),
  validate({ params: orders.shortageParams, body: shortageResolveSchema }),
  orders.updateShortage,
);
router.delete('/:id/shortages/:shortageId', requirePermission(P.SHORTAGES_MANAGE), validate({ params: orders.shortageParams }), orders.deleteShortage);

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
