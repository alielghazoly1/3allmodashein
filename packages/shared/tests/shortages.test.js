import { describe, expect, it } from 'vitest';
import { canReportShortage, requestImageLinkSchema, shortageResolveSchema, shortageSchema } from '../src/index.js';

const ID = '0123456789abcdef01234567';

describe('«النواقص»', () => {
  it('a shortage: what is missing (cleaned), how many pieces (Arabic digits too), the product or none', () => {
    expect(shortageSchema.parse({ product: ID, what: '  البلوزة  مجتش ', qty: '٢' })).toEqual({ product: ID, what: 'البلوزة مجتش', qty: 2 });
    expect(shortageSchema.parse({ product: '', what: 'شنطة الهدية' })).toEqual({ product: null, what: 'شنطة الهدية', qty: 1 });
    expect(shortageSchema.safeParse({ what: '   ' }).success).toBe(false);
    expect(shortageSchema.safeParse({ what: 'x', qty: 0 }).success).toBe(false);
    expect(shortageSchema.safeParse({ what: 'x', product: 'nope' }).success).toBe(false);
    expect(shortageSchema.safeParse({ what: 'x', extra: 1 }).success).toBe(false);
  });

  it('settled with how — or opened again', () => {
    expect(shortageResolveSchema.parse({ resolved: true, resolution: ' رجّعنا الفلوس ' })).toEqual({ resolved: true, resolution: 'رجّعنا الفلوس' });
    expect(shortageResolveSchema.safeParse({ resolved: true, resolution: '' }).success).toBe(false);
    expect(shortageResolveSchema.parse({ resolved: false })).toEqual({ resolved: false });
  });

  it('from the warehouse on — even once delivered', () => {
    expect(canReportShortage('payment_verified')).toBe(false);
    expect(canReportShortage('in_warehouse')).toBe(true);
    expect(canReportShortage('delivered')).toBe(true);
  });
});

describe("a customer's photo tied to a product link", () => {
  it('takes a SHEIN link, or null to untie it', () => {
    expect(requestImageLinkSchema.parse({ link: ' https://ar.shein.com/Dress-p-12345678.html ' }).link).toContain('p-12345678');
    expect(requestImageLinkSchema.parse({ link: '' })).toEqual({ link: null });
    expect(requestImageLinkSchema.safeParse({ link: 'https://example.com' }).success).toBe(false);
  });
});
