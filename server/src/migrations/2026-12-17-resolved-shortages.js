import { Order } from '../models/Order.js';

/**
 * The shortages page lists the orders whose shortages are all settled by a count kept on the order
 * (`resolvedShortages`, beside `openShortages`): orders of before get theirs, counted from their shortages in one
 * update (MongoDB's own pipeline: atomic per order). Orders without shortages stay as they are (0 by default).
 */
export default {
  id: '2026-12-17-resolved-shortages',
  async up() {
    const result = await Order.collection.updateMany({ 'shortages.0': { $exists: true } }, [
      {
        $set: {
          resolvedShortages: { $size: { $filter: { input: '$shortages', cond: { $ne: [{ $type: '$$this.resolvedAt' }, 'missing'] } } } },
          openShortages: { $size: { $filter: { input: '$shortages', cond: { $eq: [{ $type: '$$this.resolvedAt' }, 'missing'] } } } },
        },
      },
    ]);
    return { orders: result.modifiedCount };
  },
};
