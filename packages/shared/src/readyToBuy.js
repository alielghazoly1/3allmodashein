import { ORDER_STATUS as S } from './orderStatus.js';

/**
 * Is the order's pricing complete? «مسؤول التسعير» wrote its price in riyals, its riyal rate and how many products it
 * has. Saving them moves the order to «في انتظار الطلب من شي إن» (status «priced») — the only status a GSH takes.
 * Takes the stored order (payment.orderPriceSar, payment.sarRate, payment.itemsCount).
 */
export function isReadyToBuy(order) {
  const payment = order?.payment;
  return payment?.orderPriceSar != null && payment?.sarRate != null && payment?.itemsCount != null;
}

/**
 * When an order may be priced (or its pricing corrected): from the moment it is sent — the pricer may work while the
 * payment is being checked — until it is handed to the courier. Never once delivered, nor while its payment is refused.
 */
export const PRICEABLE_STATUSES = Object.freeze([S.PENDING, S.PAYMENT_VERIFIED, S.PRICED, S.ORDERED, S.IN_WAREHOUSE, S.SORTED, S.SHIPPING]);
export const canPriceOrder = (status) => PRICEABLE_STATUSES.includes(status);
