import { formatAddress, formatMoney, toLocalPhone } from '@3allmoda/shared';

/** Never a guess: an order without a price has no line. */
const collectLine = (collect) => {
  if (collect?.remaining == null) return null;
  return collect.remaining > 0 ? `المطلوب تحصيله: ${formatMoney(collect.remaining)}` : 'مدفوع بالكامل — مفيش تحصيل';
};

/**
 * Everything the courier needs about one order, ready to paste (their form, a WhatsApp message):
 *   منى أحمد
 *   01012345678
 *   الغربية — مركز طنطا
 *   شارع الجيش، عمارة 5
 *   طلب 3M-K7Q2M9
 *   المطلوب تحصيله: 700 ج.م.
 */
export const shippingText = (order) =>
  [order.customer?.name, order.customer?.phone && toLocalPhone(order.customer.phone), formatAddress(order.address), order.code && `طلب ${order.code}`, collectLine(order.collect)]
    .filter(Boolean)
    .join('\n');
