import { describe, expect, it } from 'vitest';
import { picksSummary, planLines, productSummary, totalsOf } from './pricing';

const PLANS = [
  { percent: 50, rate: 14 },
  { percent: 75, rate: 13 },
];

/** The text without the invisible direction marks Intl puts around numbers (what the customer reads). */
const plain = (text) => text.replace(/[\u200e\u200f\u061c\u00a0\u202f]/g, (mark) => (mark === '\u00a0' || mark === '\u202f' ? ' ' : ''));

describe('«تسعير شي إن» — the deposit plans in the quotes', () => {
  it('says what the riyals come to under each plan: the total, now, and on delivery', () => {
    expect(planLines(100, PLANS).map(plain)).toEqual([
      'مقدم 50% (الريال بـ 14 ج.م): الإجمالي 1,400.00 ج.م. — تدفع 700.00 ج.م. دلوقتي و700.00 ج.م. عند الاستلام',
      'مقدم 75% (الريال بـ 13 ج.م): الإجمالي 1,300.00 ج.م. — تدفع 975.00 ج.م. دلوقتي و325.00 ج.م. عند الاستلام',
    ]);
    expect(plain(planLines(100, [{ percent: 100, rate: 12 }])[0])).toBe('مقدم 100% (الريال بـ 12 ج.م): الإجمالي 1,200.00 ج.م. — تدفع 1,200.00 ج.م. دلوقتي');
    expect(planLines(null, PLANS)).toEqual([]);
    expect(planLines(100)).toEqual([]);
  });

  it("adds them under the order's total in the text sent to the customer — and nothing without plans", () => {
    const picks = [
      { name: 'فستان', color: 'أسود', size: { label: 'M' }, qty: 2, sar: 50, link: 'https://ar.shein.com/x-p-1.html' },
      { name: 'شنطة', qty: 1, sar: null, link: 'https://ar.shein.com/y-p-2.html' },
    ];
    expect(totalsOf(picks, 13.25)).toEqual({ pieces: 2, sar: 100, egp: 1325, missing: 1 });
    const text = plain(picksSummary(picks, 13.25, PLANS));
    expect(text).toContain('الإجمالي (قطعتين)');
    expect(text.endsWith('طرق الدفع:\nمقدم 50% (الريال بـ 14 ج.م): الإجمالي 1,400.00 ج.م. — تدفع 700.00 ج.م. دلوقتي و700.00 ج.م. عند الاستلام\nمقدم 75% (الريال بـ 13 ج.م): الإجمالي 1,300.00 ج.م. — تدفع 975.00 ج.م. دلوقتي و325.00 ج.م. عند الاستلام')).toBe(true);
    expect(picksSummary(picks, 13.25)).not.toContain('طرق الدفع');
  });

  it('one product as chosen, with its plans', () => {
    const product = { name: 'قميص', color: 'أبيض', price: { sale: 25 }, link: 'https://ar.shein.com/z-p-3.html' };
    const text = plain(productSummary({ product, size: { label: 'L', price: 30 }, qty: 2, rate: 13, plans: [PLANS[0]] }));
    expect(text.split('\n')).toEqual([
      'قميص',
      'اللون: أبيض — المقاس: L — الكمية: 2',
      'سعر القطعة: 390.00 ج.م.',
      'الإجمالي: 780.00 ج.م.',
      'https://ar.shein.com/z-p-3.html',
      '',
      'طرق الدفع:',
      'مقدم 50% (الريال بـ 14 ج.م): الإجمالي 840.00 ج.م. — تدفع 420.00 ج.م. دلوقتي و420.00 ج.م. عند الاستلام',
    ]);
    expect(productSummary({ product, size: null, qty: 1, rate: 13 })).not.toContain('طرق الدفع');
  });
});
