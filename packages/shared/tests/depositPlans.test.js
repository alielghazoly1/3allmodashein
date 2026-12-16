import { describe, expect, it } from 'vitest';
import { DEPOSIT_PLAN_LIMITS, depositPlansSchema, matchPlan, orderBalance, planOfRate, planQuote } from '../src/index.js';

const PLANS = [
  { percent: 50, rate: 14 },
  { percent: 75, rate: 13 },
];

const issues = (input) => depositPlansSchema.safeParse(input).error?.issues.map((issue) => [issue.path.join('.'), issue.message]) ?? [];

describe('deposit plans («خطط الديبوزيت»)', () => {
  it('reads the plans as typed (Arabic digits), keeps each percent once, and sorts them by the deposit', () => {
    expect(depositPlansSchema.parse({ plans: [{ percent: '٧٥', rate: '١٣' }, { percent: '50', rate: '13.999' }] })).toEqual({
      plans: [
        { percent: 50, rate: 14 },
        { percent: 75, rate: 13 },
      ],
    });
    expect(depositPlansSchema.parse({ plans: [] })).toEqual({ plans: [] }); // no plans: the rates are typed
    expect(issues({ plans: [{ percent: 50, rate: 14 }, { percent: '50', rate: 12 }] })).toEqual([['plans.1.percent', 'نسبة 50% مكتوبة مرتين']]);
    expect(issues({ plans: [{ percent: 50.5, rate: 14 }] })).toEqual([['plans.0.percent', 'النسبة رقم صحيح من غير كسور']]);
    expect(issues({ plans: [{ percent: 5, rate: 14 }] })[0][0]).toBe('plans.0.percent');
    expect(issues({ plans: [{ percent: 101, rate: 14 }] })[0][0]).toBe('plans.0.percent');
    expect(issues({ plans: [{ percent: 50, rate: 0.5 }] })[0][0]).toBe('plans.0.rate');
    expect(issues({ plans: [{ percent: 50, rate: 'abc' }] })[0][0]).toBe('plans.0.rate');
    expect(issues({ plans: [{ percent: 50 }] })[0][0]).toBe('plans.0.rate');
    expect(issues({ plans: [{ percent: 50, rate: 14, note: 'x' }] })).toHaveLength(1); // nothing else is stored
    const tooMany = Array.from({ length: DEPOSIT_PLAN_LIMITS.max + 1 }, (_, i) => ({ percent: 10 + i * 10, rate: 14 }));
    expect(issues({ plans: tooMany })).toEqual([['plans', `أقصى عدد ${DEPOSIT_PLAN_LIMITS.max} خطط`]]);
  });

  it('prices an order under a plan to the pound, the deposit rounded up so it never falls short', () => {
    expect(planQuote(100, { percent: 50, rate: 14 })).toEqual({ total: 1400, deposit: 700, remaining: 700 });
    expect(planQuote(100, { percent: 75, rate: 13 })).toEqual({ total: 1300, deposit: 975, remaining: 325 });
    expect(planQuote(100.07, { percent: 50, rate: 14 })).toEqual({ total: 1401, deposit: 701, remaining: 700 }); // 700.5 → 701
    expect(planQuote(250.5, { percent: 100, rate: 13.25 })).toEqual({ total: 3319, deposit: 3319, remaining: 0 });
    // the same total as the order's own balance, to the pound
    expect(planQuote(250.5, { percent: 50, rate: 13.25 }).total).toBe(orderBalance({ receivedAmount: 1, orderPriceSar: 250.5, sarRate: 13.25 }).total);
    expect(planQuote(null, PLANS[0])).toBeNull();
    expect(planQuote(0, PLANS[0])).toBeNull();
    expect(planQuote(100, null)).toBeNull();
  });

  it('points out the plan the deposit pays for: the best rate it covers', () => {
    // the owner's example: 100 riyals, 1,000 pounds paid → 75% at 13 (975 of 1,300): 325 left
    expect(matchPlan(PLANS, { orderPriceSar: 100, receivedAmount: 1000 })).toEqual({ plan: PLANS[1], quote: { total: 1300, deposit: 975, remaining: 325 } });
    // 800 covers 50% at 14 (700 of 1,400) but not 75%
    expect(matchPlan(PLANS, { orderPriceSar: 100, receivedAmount: 800 }).plan).toEqual(PLANS[0]);
    expect(matchPlan(PLANS, { orderPriceSar: 100, receivedAmount: 700 }).plan).toEqual(PLANS[0]); // exactly the deposit
    expect(matchPlan(PLANS, { orderPriceSar: 100, receivedAmount: 699.99 })).toBeNull(); // covers no plan
    expect(matchPlan(PLANS, { orderPriceSar: null, receivedAmount: 1000 })).toBeNull();
    expect(matchPlan(PLANS, { orderPriceSar: 100, receivedAmount: null })).toBeNull();
    expect(matchPlan([], { orderPriceSar: 100, receivedAmount: 1000 })).toBeNull();
    // two plans at the same rate: the smaller deposit
    expect(matchPlan([{ percent: 60, rate: 13 }, { percent: 40, rate: 13 }], { orderPriceSar: 100, receivedAmount: 1300 }).plan.percent).toBe(40);
  });

  it('finds the plan an order was priced with by its rate', () => {
    expect(planOfRate(PLANS, 13)).toEqual(PLANS[1]);
    expect(planOfRate(PLANS, '14')).toEqual(PLANS[0]);
    expect(planOfRate(PLANS, 13.5)).toBeNull();
    expect(planOfRate(PLANS, null)).toBeNull();
  });
});
