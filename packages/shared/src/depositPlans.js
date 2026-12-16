import { z } from 'zod';
import { parseAmount } from './schemas.js';
import { SAR_RATE_LIMITS } from './shein.js';

/**
 * «خطط الديبوزيت» — what the customer pays first, and the riyal rate that comes with it: paying more first buys a
 * better rate (50% → the riyal at 14, 75% → at 13…). «مسؤول التسعير» writes them once; pricing an order, one tap on a
 * plan gives its rate, and the plan the customer's deposit pays for is pointed out (matchPlan).
 * Only the plans are stored (site settings): an order keeps its own rate, so changing a plan never changes an order.
 */
export const DEPOSIT_PLAN_LIMITS = Object.freeze({ max: 6, minPercent: 10, maxPercent: 100 });

const round2 = (value) => Math.round(value * 100) / 100;

const percentSchema = z.preprocess(
  parseAmount,
  z
    .number({ error: 'اكتب نسبة الديبوزيت بالأرقام' })
    .int('النسبة رقم صحيح من غير كسور')
    .min(DEPOSIT_PLAN_LIMITS.minPercent, `أقل نسبة ${DEPOSIT_PLAN_LIMITS.minPercent}%`)
    .max(DEPOSIT_PLAN_LIMITS.maxPercent, `أقصى نسبة ${DEPOSIT_PLAN_LIMITS.maxPercent}%`),
);

const planRateSchema = z
  .preprocess(
    parseAmount,
    z
      .number({ error: 'اكتب سعر الريال بالأرقام' })
      .min(SAR_RATE_LIMITS.min, `سعر الريال لازم يكون ${SAR_RATE_LIMITS.min} جنيه أو أكتر`)
      .max(SAR_RATE_LIMITS.max, `سعر الريال كبير جداً — اكتب سعر الريال الواحد بالجنيه (أقل من ${SAR_RATE_LIMITS.max})`),
  )
  .transform(round2);

export const depositPlanSchema = z.strictObject({ percent: percentSchema, rate: planRateSchema });

/** PUT /admin/orders/deposit-plans — the whole list, as the form sends it (saved sorted by percent, each percent once). */
export const depositPlansSchema = z.strictObject({
  plans: z
    .array(depositPlanSchema, { error: 'الخطط مش مظبوطة' })
    .max(DEPOSIT_PLAN_LIMITS.max, `أقصى عدد ${DEPOSIT_PLAN_LIMITS.max} خطط`)
    .superRefine((plans, ctx) => {
      const seen = new Set();
      plans.forEach((plan, index) => {
        if (seen.has(plan.percent)) ctx.addIssue({ code: 'custom', path: [index, 'percent'], message: `نسبة ${plan.percent}% مكتوبة مرتين` });
        seen.add(plan.percent);
      });
    })
    .transform((plans) => [...plans].sort((a, b) => a.percent - b.percent)),
});

/**
 * An order's price under a plan — whole pounds, counted in integer cents like orderBalance:
 *   total     — price × the plan's rate
 *   deposit   — the plan's share of it, rounded up (a deposit never falls short)
 *   remaining — what is left to pay on delivery
 * null while the price is unknown.
 */
export function planQuote(orderPriceSar, plan) {
  const price = Number(orderPriceSar);
  if (!plan || !Number.isFinite(price) || price <= 0) return null;
  const total = Math.round((Math.round(price * 100) * Math.round(plan.rate * 100)) / 10_000);
  const deposit = Math.min(total, Math.ceil((total * plan.percent) / 100));
  return { total, deposit, remaining: total - deposit };
}

/**
 * The plan the customer's deposit pays for: of the plans whose deposit it covers, the one with the best (lowest) total
 * — paying 1,000 on a 100-riyal order covers 75% at 13 (975 of 1,300), so the order is priced at 13.
 * null when the price or the amount is unknown, or the amount covers no plan.
 */
export function matchPlan(plans = [], { orderPriceSar, receivedAmount } = {}) {
  const paid = Number(receivedAmount);
  if (!Number.isFinite(paid) || paid <= 0) return null;
  let best = null;
  for (const plan of plans) {
    const quote = planQuote(orderPriceSar, plan);
    if (!quote || quote.deposit > paid) continue;
    if (!best || quote.total < best.quote.total || (quote.total === best.quote.total && plan.percent < best.plan.percent)) best = { plan, quote };
  }
  return best;
}

/** The plan an order was priced with, found by its rate (several plans may share a rate: the smaller deposit). */
export const planOfRate = (plans = [], rate) => (rate == null ? null : (plans.find((plan) => plan.rate === Number(rate)) ?? null));
