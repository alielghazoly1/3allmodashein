import { z } from 'zod';
import { parseAmount } from './schemas.js';
import { SAR_RATE_LIMITS } from './shein.js';

/**
 * An order's money (team · customer: what is left to pay). Three numbers, by two people:
 *   receivedAmount — the pounds that really arrived (the deposit): the payment reviewer, confirming the money
 *   orderPriceSar  — the order's price on SHEIN, in Saudi riyals    ┐ «مسؤول التسعير», with how many products
 *   sarRate        — the pounds of one riyal for this order          ┘ the order has (their own number: 12.5, 13, 14…)
 * Everything else is worked out from them, here only, the same way on the server, the dashboard and the customer's
 * page: the order's total in pounds, the share paid as a deposit, and what is left to pay when the order is delivered.
 * Only the three numbers are stored — a corrected rate or price corrects every figure at once.
 */

const MAX_AMOUNT = 100_000_000;
const round2 = (value) => (value == null ? value : Math.round(value * 100) / 100);

const amountNumber = (label) =>
  z
    .number({ error: `اكتب ${label} بالأرقام` })
    .min(0, `${label} لازم يكون صفر أو أكتر`)
    .max(MAX_AMOUNT, `${label} كبير جداً`);

const requiredPositiveAmount = (label) =>
  z.preprocess(parseAmount, amountNumber(label).gt(0, `${label} لازم يكون أكبر من صفر`)).transform(round2);

/** One riyal in pounds, for one order (Arabic digits and «١٣٫٥» welcome). */
const rateSchema = z
  .preprocess(
    parseAmount,
    z
      .number({ error: 'اكتب سعر الريال بالأرقام' })
      .min(SAR_RATE_LIMITS.min, `سعر الريال لازم يكون ${SAR_RATE_LIMITS.min} جنيه أو أكتر`)
      .max(SAR_RATE_LIMITS.max, `سعر الريال كبير جداً — اكتب سعر الريال الواحد بالجنيه (أقل من ${SAR_RATE_LIMITS.max})`),
  )
  .transform(round2);

/** POST /admin/orders/:id/verify-payment — the payment reviewer: the money arrived, and how much. */
export const verifyPaymentSchema = z.strictObject({
  receivedAmount: requiredPositiveAmount('المبلغ اللي وصل'),
});

/** PATCH /admin/orders/:id/payment — the amount received, corrected. */
export const updatePaymentSchema = z.strictObject({
  receivedAmount: requiredPositiveAmount('المبلغ اللي وصل'),
});

/** How many products one order can have (what the sorting team checks against when the bag is opened). */
export const ORDER_ITEMS_MAX = 999;

const itemsCountSchema = z.preprocess(
  parseAmount,
  z
    .number({ error: 'اكتب عدد المنتجات بالأرقام' })
    .int('عدد المنتجات لازم يكون رقم صحيح')
    .min(1, 'أقل عدد منتج واحد')
    .max(ORDER_ITEMS_MAX, `أقصى عدد ${ORDER_ITEMS_MAX} منتج`),
);

/**
 * PUT /admin/orders/:id/pricing — «مسؤول التسعير»: the order's price in riyals, this order's riyal rate and how many
 * products it has. Saved, the order is ready to be bought (readyToBuy.js).
 */
export const orderPricingSchema = z.strictObject({
  orderPriceSar: requiredPositiveAmount('سعر الأوردر بالريال'),
  sarRate: rateSchema,
  itemsCount: itemsCountSchema,
});

/**
 * The order's balance, from its three numbers (null until all three are known):
 *   total          — the order in pounds: price × rate, to the whole pound
 *   paid           — the deposit that arrived
 *   depositPercent — the share of the total it covers (whole %)
 *   remaining      — what the customer pays when the order is delivered (never below 0)
 *   extra          — paid above the total (to give back or keep for the next order), else 0
 * Cents are counted as integers: 250.5 × 13.25 never drifts.
 */
export function orderBalance({ receivedAmount, orderPriceSar, sarRate } = {}) {
  if (receivedAmount == null || orderPriceSar == null || sarRate == null) return null;
  const total = Math.round((Math.round(orderPriceSar * 100) * Math.round(sarRate * 100)) / 10_000);
  const paidCents = Math.round(receivedAmount * 100);
  const diff = total * 100 - paidCents;
  return {
    total,
    paid: paidCents / 100,
    depositPercent: total > 0 ? Math.min(999, Math.round((paidCents / (total * 100)) * 100)) : null,
    remaining: Math.max(0, diff) / 100,
    extra: Math.max(0, -diff) / 100,
  };
}

/**
 * The numbers the reviewer may type as they write (strings, Arabic digits…) → the same balance, for a live preview
 * (null while one of them is missing or not a valid number).
 */
export function previewBalance({ receivedAmount, orderPriceSar, sarRate }) {
  const read = (value, min = 0) => {
    const number = parseAmount(value);
    return Number.isFinite(number) && number >= min ? number : null;
  };
  const rate = read(sarRate, SAR_RATE_LIMITS.min);
  return orderBalance({ receivedAmount: read(receivedAmount), orderPriceSar: read(orderPriceSar), sarRate: rate != null && rate <= SAR_RATE_LIMITS.max ? rate : null });
}
