import { ORDER_STATUS as S } from '@3allmoda/shared';
import { Order } from '../models/Order.js';
import { PRICED_FIELDS } from '../modules/orders/order.service.js';

/**
 * The «priced» stage (في انتظار الطلب من شي إن) is new: orders already priced while still «تم التحقق من الدفع» move to
 * it, their «التسعير» step written for whoever priced them, when they did (never before the payment was confirmed).
 * One update for all of them (MongoDB's own pipeline: atomic per order); orders not priced in full stay where they are.
 */
export default {
  id: '2026-12-17-priced-stage',
  async up() {
    const result = await Order.collection.updateMany({ status: S.PAYMENT_VERIFIED, ...PRICED_FIELDS }, [
      {
        $set: {
          status: S.PRICED,
          timeline: {
            $concatArrays: [
              '$timeline',
              [{ status: S.PRICED, by: '$payment.pricedBy', at: { $ifNull: [{ $max: ['$payment.pricedAt', '$payment.verifiedAt'] }, '$$NOW'] } }],
            ],
          },
        },
      },
    ]);
    return { orders: result.modifiedCount };
  },
};
