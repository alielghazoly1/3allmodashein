import { formatAddress, toLocalPhone } from '@3allmoda/shared';

/**
 * Everything the courier needs about one order, ready to paste (their form, a WhatsApp message):
 *   منى أحمد
 *   01012345678
 *   الغربية — مركز طنطا
 *   شارع الجيش، عمارة 5
 *   طلب 3M-K7Q2M9
 */
export const shippingText = (order) =>
  [order.customer?.name, order.customer?.phone && toLocalPhone(order.customer.phone), formatAddress(order.address), order.code && `طلب ${order.code}`]
    .filter(Boolean)
    .join('\n');
