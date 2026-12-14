/**
 * May the order be bought on SHEIN (enter a GSH)? Only once «مسؤول التقسيم» split it into its products and priced it
 * (its price in riyals and its riyal rate) — no separate confirmation: saving them is the OK, and taking them away
 * (an empty list) closes it again. Takes the stored order (products, payment.orderPriceSar, payment.sarRate).
 */
export function isReadyToBuy(order) {
  return (order?.products?.length ?? 0) > 0 && order.payment?.orderPriceSar != null && order.payment?.sarRate != null;
}
