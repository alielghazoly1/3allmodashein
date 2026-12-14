/**
 * May the order be bought on SHEIN (enter a GSH)? Only once «مسؤول التسعير» priced it: its price in riyals, its riyal
 * rate and how many products it has. Saving them is the OK — there is no other step.
 * Takes the stored order (payment.orderPriceSar, payment.sarRate, payment.itemsCount).
 */
export function isReadyToBuy(order) {
  const payment = order?.payment;
  return payment?.orderPriceSar != null && payment?.sarRate != null && payment?.itemsCount != null;
}
