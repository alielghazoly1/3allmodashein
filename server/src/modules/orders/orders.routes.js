import { Router } from 'express';
import { createOrderSchema, editOrderAddressSchema, editOrderRequestSchema, legacyCreateOrderSchema, orderUploadSchema } from '@3allmoda/shared';
import { validate } from '../../middlewares/validate.js';
import { requireCustomer } from '../../middlewares/auth.js';
import { imageUpload, orderFileUpload } from '../../middlewares/upload.js';
import { customerUploadLimiter, orderFileLimiter } from '../../middlewares/rateLimit.js';
import { idParams } from '../../core/http.js';
import * as orders from './orders.controller.js';

const router = Router();

router.use(requireCustomer);

router.get('/', validate({ query: orders.myOrdersQuery }), orders.listMyOrders);

// the files of the order being prepared, one at a time, as soon as they are picked
router.post('/uploads', orderFileLimiter, orderFileUpload(), validate({ body: orderUploadSchema }), orders.uploadOrderFile);
router.delete('/uploads/:id', validate({ params: idParams }), orders.discardOrderFile);

/**
 * Sending the order: JSON naming the files already uploaded. A page opened before the update still sends the receipt
 * as the file of a multipart form, with its links typed one by one — accepted as before.
 */
const validateNewOrder = (req, res, next) => validate({ body: req.file ? legacyCreateOrderSchema : createOrderSchema })(req, res, next);
router.post('/', customerUploadLimiter, imageUpload('receipt', { required: false }), validateNewOrder, orders.createOrder);

router.get('/:id', validate({ params: idParams }), orders.getMyOrder);

// after sending: the request until the payment is confirmed, the address until the order reaches the warehouse
router.patch('/:id/request', validate({ params: idParams, body: editOrderRequestSchema }), orders.editRequest);
router.patch('/:id/address', validate({ params: idParams, body: editOrderAddressSchema }), orders.editAddress);

router.post(
  '/:id/receipt',
  validate({ params: idParams }),
  customerUploadLimiter,
  imageUpload('receipt', { message: 'ارفع صورة الوصل الجديدة' }),
  orders.resubmitReceipt,
);

export default router;
