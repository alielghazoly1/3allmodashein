import { Router } from 'express';
import { createOrderSchema } from '@3allmoda/shared';
import { validate } from '../../middlewares/validate.js';
import { requireCustomer } from '../../middlewares/auth.js';
import { imageUpload } from '../../middlewares/upload.js';
import { customerUploadLimiter } from '../../middlewares/rateLimit.js';
import { idParams } from '../../core/http.js';
import * as orders from './orders.controller.js';

const router = Router();

router.use(requireCustomer);

router.get('/', validate({ query: orders.myOrdersQuery }), orders.listMyOrders);

router.post(
  '/',
  customerUploadLimiter,
  imageUpload('receipt', { message: 'ارفع صورة وصل الدفع' }),
  validate({ body: createOrderSchema }),
  orders.createOrder,
);

router.get('/:id', validate({ params: idParams }), orders.getMyOrder);

router.post(
  '/:id/receipt',
  validate({ params: idParams }),
  customerUploadLimiter,
  imageUpload('receipt', { message: 'ارفع صورة الوصل الجديدة' }),
  orders.resubmitReceipt,
);

export default router;
