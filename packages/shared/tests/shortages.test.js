import { describe, expect, it } from 'vitest';
import { canReportShortage, shortageResolveSchema, shortageSchema } from '../src/index.js';

describe('«النواقص»', () => {
  it('a shortage: what is missing (cleaned) and how many pieces (Arabic digits too)', () => {
    expect(shortageSchema.parse({ what: '  البلوزة  مجتش ', qty: '٢' })).toEqual({ what: 'البلوزة مجتش', qty: 2 });
    expect(shortageSchema.parse({ what: 'شنطة الهدية' })).toEqual({ what: 'شنطة الهدية', qty: 1 });
    expect(shortageSchema.safeParse({ what: '   ' }).success).toBe(false);
    expect(shortageSchema.safeParse({ what: 'x', qty: 0 }).success).toBe(false);
    expect(shortageSchema.safeParse({ what: 'x', product: '0123456789abcdef01234567' }).success).toBe(false); // no products any more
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
