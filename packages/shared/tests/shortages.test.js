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

describe('sameSheinProduct', () => {
  it('the same product whatever the query string or the store; different products never', async () => {
    const { sameSheinProduct } = await import('../src/index.js');
    expect(sameSheinProduct('https://ar.shein.com/Dress-p-12345678.html', 'https://ar.shein.com/Dress-p-12345678.html?src_identifier=bag')).toBe(true);
    expect(sameSheinProduct('https://ar.shein.com/Dress-p-12345678.html', 'https://ar.shein.com/Dress-p-87654321.html')).toBe(false);
    expect(sameSheinProduct('', 'https://ar.shein.com/Dress-p-12345678.html')).toBe(false);
  });
});

describe('a SHEIN link with words around it', () => {
  it("is taken out of the app's share message; a text without one is refused", async () => {
    const { firstSheinLink, productLinkSchema } = await import('../src/index.js');
    const shared = 'لقيت المنتج ده على SHEIN 😍 https://onelink.shein.com/12/4abcd5efgh6i شوفيه';
    expect(firstSheinLink(shared)).toBe('https://onelink.shein.com/12/4abcd5efgh6i');
    expect(productLinkSchema.parse('عايزة ده مقاس M ar.shein.com/Dress-p-12345678.html')).toBe('https://ar.shein.com/Dress-p-12345678.html');
    expect(productLinkSchema.safeParse('فستان أحمر https://example.com/x').success).toBe(false);
    expect(productLinkSchema.safeParse('فستان أحمر').success).toBe(false);
    expect(productLinkSchema.safeParse('https://ar.shein.com/"><script>alert(1)</script>').success).toBe(false);
    expect(firstSheinLink('شوفي <b>ده</b> https://ar.shein.com/Dress-p-12345678.html')).toBeNull();
  });
});
