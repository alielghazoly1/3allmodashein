import { describe, expect, it } from 'vitest';
import { formatRate, orderBalance, orderPricingSchema, previewBalance, updatePaymentSchema, verifyPaymentSchema } from '../src/index.js';

describe('the order balance', () => {
  it('total = price × rate (whole pounds), the deposit share and what is left for delivery', () => {
    expect(orderBalance({ receivedAmount: 1500, orderPriceSar: 250, sarRate: 13.5 })).toEqual({
      total: 3375,
      paid: 1500,
      depositPercent: 44,
      remaining: 1875,
      extra: 0,
    });
    // cents never drift
    expect(orderBalance({ receivedAmount: 1000.1, orderPriceSar: 250.5, sarRate: 13.25 })).toMatchObject({ total: 3319, remaining: 2318.9 });
    // paid more than the total: nothing left, the extra is shown
    expect(orderBalance({ receivedAmount: 4000, orderPriceSar: 250, sarRate: 13.5 })).toMatchObject({ remaining: 0, extra: 625, depositPercent: 119 });
    expect(orderBalance({ receivedAmount: 1500, orderPriceSar: 250 })).toBeNull();
    expect(orderBalance()).toBeNull();
  });

  it('previews what the reviewer is typing (Arabic digits too), nothing while a number is missing or wrong', () => {
    expect(previewBalance({ receivedAmount: '١٬٥٠٠', orderPriceSar: '250', sarRate: '١٣٫٥' })).toMatchObject({ total: 3375, remaining: 1875 });
    expect(previewBalance({ receivedAmount: '1500', orderPriceSar: '250', sarRate: '' })).toBeNull();
    expect(previewBalance({ receivedAmount: '1500', orderPriceSar: '250', sarRate: '500' })).toBeNull();
  });

  it('the payment reviewer writes the amount only; the splitter the price and its rate — both required', () => {
    expect(verifyPaymentSchema.parse({ receivedAmount: '١٬٥٠٠' })).toEqual({ receivedAmount: 1500 });
    expect(verifyPaymentSchema.safeParse({ receivedAmount: '1500', orderPriceSar: '250' }).success).toBe(false);
    expect(updatePaymentSchema.parse({ receivedAmount: '1600' })).toEqual({ receivedAmount: 1600 });
    expect(updatePaymentSchema.safeParse({ sarRate: '14' }).success).toBe(false);
    expect(orderPricingSchema.parse({ orderPriceSar: '٢٥٠', sarRate: '١٣٫٥' })).toEqual({ orderPriceSar: 250, sarRate: 13.5 });
    const noRate = orderPricingSchema.safeParse({ orderPriceSar: '250', sarRate: '' });
    expect(noRate.error.issues[0].path).toEqual(['sarRate']);
    expect(orderPricingSchema.safeParse({ orderPriceSar: '0', sarRate: '13' }).success).toBe(false);
    expect(orderPricingSchema.safeParse({ orderPriceSar: '250', sarRate: '0.5' }).success).toBe(false);
  });

  it('formats a rate', () => {
    expect(formatRate(13.5)).toContain('ج.م');
    expect(formatRate(null)).toBe('—');
  });
});
