import { orderDelay } from '@3allmoda/shared';

/** When an order row entered its current stage: its last step, or its creation. */
export const orderStageSince = (order) => order.lastStep?.at ?? order.createdAt;

/** { late, inStageMs, limitMs } for an order row — late once it stayed longer than its stage allows (LATE_AFTER_HOURS). */
export const orderRowDelay = (order, now) => orderDelay({ status: order.status, since: orderStageSince(order) }, now);
