/**
 * «تأكيد التقسيم» — «مسؤول التقسيم» gave the order its OK: the split is confirmed as the list is now (a list saved
 * again after the OK needs a new one). Only then can the order be bought on SHEIN (enter a GSH).
 * Takes the stored order ({ split: { confirmedAt, rev }, productsRev }).
 */
export function isSplitConfirmed(order) {
  return Boolean(order?.split?.confirmedAt) && (order.split.rev ?? 0) === (order.productsRev ?? 0);
}
