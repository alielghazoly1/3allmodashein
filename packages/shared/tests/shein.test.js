import { describe, expect, it } from 'vitest';
import {
  PERMISSIONS,
  ROLE_META,
  SHEIN_STORE,
  permissionsForRoles,
  sarRateSchema,
  sarToEgp,
  sheinGoodsIdSchema,
  sheinImage,
  sheinLookupSchema,
  sheinStoreName,
} from '../src/index.js';

/* «تسعير شي إن» — the rules shared by the API and the dashboard. */

describe('SHEIN prices in pounds', () => {
  it('turns riyals into pounds at the rate, to the piaster', () => {
    expect(sarToEgp(106.82, 13.25)).toBe(1415.37);
    expect(sarToEgp(89, 13.25)).toBe(1179.25);
    expect(sarToEgp('99.5', '13')).toBe(1293.5);
    expect(sarToEgp(0, 13.25)).toBe(0);
  });

  it('gives nothing without a price or a rate (the page then shows riyals)', () => {
    for (const [sar, rate] of [
      [null, 13],
      [99, null],
      [99, 0],
      [99, -2],
      ['abc', 13],
      [undefined, 13],
    ]) {
      expect(sarToEgp(sar, rate), `${sar} × ${rate}`).toBeNull();
    }
  });

  it('only prices from the Saudi store, and names the others', () => {
    expect(SHEIN_STORE).toMatchObject({ country: 'SA', currency: 'SAR' });
    expect(sheinStoreName('ae')).toBe('الإمارات');
    expect(sheinStoreName('EG')).toBe('مصر');
    expect(sheinStoreName('zz')).toBe('ZZ');
  });
});

describe('what the team pastes', () => {
  it('keeps the SHEIN link of the message the app shares', () => {
    const message = `Calvornis قميص رجالي رسمي كاجوال
لقد اكتشفت منتجات رائعة على موقع شي إن، تعالوا وتحققوا منها!
https://onelink.shein.com/64/6b8qf4eihuuo?shc=2_RMy3SNtjvt6`;
    expect(sheinLookupSchema.parse({ link: message })).toEqual({ link: 'https://onelink.shein.com/64/6b8qf4eihuuo?shc=2_RMy3SNtjvt6' });
    expect(sheinLookupSchema.parse({ link: 'ar.shein.com/Dress-p-12345678.html', fresh: true })).toEqual({
      link: 'https://ar.shein.com/Dress-p-12345678.html',
      fresh: true,
    });
  });

  it('refuses anything without a SHEIN link, in Arabic', () => {
    for (const link of ['', '   ', 'شوفي الفستان ده', 'https://evil.com/p-123456.html', 'javascript:alert(1)', 'x'.repeat(4001)]) {
      const result = sheinLookupSchema.safeParse({ link });
      expect(result.success, link.slice(0, 30)).toBe(false);
      expect(result.error.issues[0].message).toMatch(/[؀-ۿ]/);
    }
    expect(sheinLookupSchema.safeParse({ link: 'https://ar.shein.com/p-12345678.html', extra: 1 }).success).toBe(false);
  });

  it('accepts only SHEIN product ids', () => {
    expect(sheinGoodsIdSchema.safeParse('568352021').success).toBe(true);
    for (const id of ['abc', '12', '568352021x', '../x', '1'.repeat(21)]) expect(sheinGoodsIdSchema.safeParse(id).success, id).toBe(false);
  });
});

describe('SHEIN photos for phones', () => {
  const host = 'https://img.ltwebstatic.com/v4/j';

  it('asks SHEIN for the width shown, in WebP', () => {
    expect(sheinImage(`${host}/dps/PS2026/2eb4_thumbnail_900x.webp`, 600)).toBe(`${host}/dps/PS2026/2eb4_thumbnail_600x.webp`);
    expect(sheinImage(`${host}/pi/2026/07/30/b2/1785.jpg`, 220)).toBe(`${host}/pi/2026/07/30/b2/1785_thumbnail_220x.webp`);
    expect(sheinImage(`${host}/dps/PS2026/497b_square.jpg`, 220)).toBe(`${host}/dps/PS2026/497b_square_thumbnail_220x.webp`);
    expect(sheinImage('https://img.ltwebstatic.com/images3_pi/2023/abc_thumbnail_405x552.jpg?v=1')).toBe('https://img.ltwebstatic.com/images3_pi/2023/abc_thumbnail_600x.webp?v=1');
  });

  it('leaves any other address as it is', () => {
    expect(sheinImage('https://evil.example/a.jpg', 220)).toBe('https://evil.example/a.jpg');
    expect(sheinImage('http://img.ltwebstatic.com/a.jpg', 220)).toBe('http://img.ltwebstatic.com/a.jpg');
    expect(sheinImage('https://img.ltwebstatic.com.evil.example/a.jpg', 220)).toBe('https://img.ltwebstatic.com.evil.example/a.jpg');
    expect(sheinImage(`${host}/no-extension`, 220)).toBe(`${host}/no-extension`);
    expect(sheinImage(null)).toBeNull();
    expect(sheinImage(undefined)).toBeNull();
  });
});

describe('the customers\' tool', () => {
  it('asks for one product only', () => {
    expect(sheinLookupSchema.parse({ link: 'https://onelink.shein.com/64/abc123?shc=x', productOnly: true }).productOnly).toBe(true);
    expect(sheinLookupSchema.safeParse({ link: 'https://onelink.shein.com/64/abc123', productOnly: 'yes' }).success).toBe(false);
  });
});

describe('the riyal rate', () => {
  it('reads Arabic digits and decimal commas', () => {
    expect(sarRateSchema.parse({ sarRate: '١٣٫٢٥' })).toEqual({ sarRate: 13.25 });
    expect(sarRateSchema.parse({ sarRate: '13.25' })).toEqual({ sarRate: 13.25 });
    expect(sarRateSchema.parse({ sarRate: 14 })).toEqual({ sarRate: 14 });
    expect(sarRateSchema.parse({ sarRate: '13.123456' })).toEqual({ sarRate: 13.1235 });
  });

  it('stops typos before they reach a price', () => {
    for (const sarRate of ['1325', '0', '-3', '0.5', 'abc', '', null]) {
      const result = sarRateSchema.safeParse({ sarRate });
      expect(result.success, String(sarRate)).toBe(false);
      expect(result.error.issues[0].message).toMatch(/[؀-ۿ]/);
    }
  });

  it('the tool is the owner\'s until a role gets it', () => {
    expect(permissionsForRoles(['owner'])).toContain(PERMISSIONS.SHEIN_LOOKUP);
    const others = Object.entries(ROLE_META).filter(([role]) => role !== 'owner');
    for (const [role, meta] of others) expect(meta.permissions, role).not.toContain(PERMISSIONS.SHEIN_LOOKUP);
  });
});
