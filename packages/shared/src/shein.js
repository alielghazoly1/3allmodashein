/**
 * «تسعير شي إن» — a SHEIN product or shared bag, read from the SAUDI store and priced in Egyptian pounds.
 *
 * The customer shops in the SHEIN app on the Saudi store, so the link must come from there: prices are in riyals,
 * and the owner decides what one riyal costs in pounds (the rate is saved in the site settings). The API reads the
 * link; the pages turn riyals into pounds with sarToEgp, so everybody gets the same number.
 */
import { z } from 'zod';
import { extractLinks, normalizeProductLink } from './links.js';
import { parseAmount } from './schemas.js';

/** The only store we price from. */
export const SHEIN_STORE = Object.freeze({ country: 'SA', currency: 'SAR', label: 'شي إن السعودية' });

/** One riyal in pounds: a sanity range, so a typo (1325 instead of 13.25) never reaches a price. */
export const SAR_RATE_LIMITS = Object.freeze({ min: 1, max: 100 });

/** Largest quantity of one product in the calculator. */
export const SHEIN_MAX_QTY = 99;

/** SHEIN stores the link may come from, by the country code SHEIN puts in its share links. */
const STORE_COUNTRIES = Object.freeze({
  SA: 'السعودية',
  AE: 'الإمارات',
  EG: 'مصر',
  KW: 'الكويت',
  QA: 'قطر',
  BH: 'البحرين',
  OM: 'عمان',
  JO: 'الأردن',
  IQ: 'العراق',
  LB: 'لبنان',
  MA: 'المغرب',
  US: 'أمريكا',
  GB: 'بريطانيا',
  FR: 'فرنسا',
  DE: 'ألمانيا',
  TR: 'تركيا',
});

/** "AE" → "الإمارات" (the code itself when we don't know the country). */
export const sheinStoreName = (country) => STORE_COUNTRIES[String(country ?? '').toUpperCase()] ?? String(country ?? '').toUpperCase();

/**
 * Riyals → pounds at the owner's rate, to the piaster: sarToEgp(106.82, 13.25) → 1415.37.
 * null when either is missing — the page then shows the riyal price alone.
 */
export function sarToEgp(sar, rate) {
  const amount = Number(sar);
  const perRiyal = Number(rate);
  if (sar == null || rate == null || !Number.isFinite(amount) || !Number.isFinite(perRiyal) || perRiyal <= 0) return null;
  return Math.round(amount * perRiyal * 100) / 100;
}

/**
 * What the team pastes: the link, or the whole message the SHEIN app shares ("لقد اكتشفت منتجات… https://onelink…").
 * The first SHEIN link in it is the one read.
 */
export const sheinLookupSchema = z.strictObject({
  link: z
    .string({ error: 'الصق اللينك من شي إن' })
    .max(4000, 'النص طويل جداً — الصق اللينك بس')
    .transform((text, ctx) => {
      const link = extractLinks(text).map(normalizeProductLink).find(Boolean);
      if (link) return link;
      ctx.addIssue({
        code: 'custom',
        message: text.trim() ? 'مفيش لينك شي إن في اللي لصقته — انسخ اللينك من زرار المشاركة في شي إن' : 'الصق اللينك من شي إن',
      });
      return z.NEVER;
    }),
  /** Read SHEIN again instead of the copy saved a few minutes ago (costs one call of the monthly plan). */
  fresh: z.boolean().optional(),
  /** The customers' tool: one product only — a bag link is refused before anything is spent. */
  productOnly: z.boolean().optional(),
});

/** SHEIN's image host: every photo of a product comes from it, in any width asked for. */
const SHEIN_IMAGE = /^https:\/\/([a-z0-9-]+\.)*ltwebstatic\.com\//i;
const IMAGE_SUFFIX = /(?:_thumbnail_\d+x\d*)?\.(?:jpe?g|png|webp)$/i;

/**
 * A SHEIN photo in the width the page shows it (WebP, which every phone we support reads): SHEIN serves each photo
 * in any width — 930 KB at full size, 70 KB at 600 px, 16 KB at 220 px (measured 2026-12-14), so phones on mobile data
 * load what they need only. Any other address comes back as it is.
 *   sheinImage('https://img.ltwebstatic.com/…/abc_thumbnail_900x.webp', 600) → 'https://img.ltwebstatic.com/…/abc_thumbnail_600x.webp'
 */
export function sheinImage(url, width = 600) {
  if (typeof url !== 'string' || !SHEIN_IMAGE.test(url)) return url ?? null;
  const [path, query = ''] = url.split(/(?=[?#])/);
  if (!IMAGE_SUFFIX.test(path)) return url;
  return `${path.replace(IMAGE_SUFFIX, `_thumbnail_${Math.round(width)}x.webp`)}${query}`;
}

/** The SHEIN data provider's key (omkar.cloud → API Key), pasted by the owner in the dashboard. */
export const sheinApiKeySchema = z.strictObject({
  apiKey: z
    .string({ error: 'الصق مفتاح الخدمة' })
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .min(16, 'المفتاح قصير — انسخه كله من omkar.cloud')
        .max(200, 'ده مش مفتاح — انسخ الـ API Key بس')
        .regex(/^[\x21-\x7e]+$/, 'المفتاح فيه مسافات أو حروف مش مظبوطة — انسخه تاني'),
    ),
});

/** One riyal in pounds, set by the owner ("13.25", "١٣٫٢٥"). */
export const sarRateSchema = z.strictObject({
  sarRate: z
    .preprocess(
      parseAmount,
      z
        .number({ error: 'اكتب سعر الريال بالأرقام' })
        .min(SAR_RATE_LIMITS.min, `سعر الريال لازم يكون ${SAR_RATE_LIMITS.min} جنيه أو أكتر`)
        .max(SAR_RATE_LIMITS.max, `سعر الريال كبير جداً — اكتب سعر الريال الواحد بالجنيه (أقل من ${SAR_RATE_LIMITS.max})`),
    )
    .transform((value) => Math.round(value * 10_000) / 10_000),
});

/** A SHEIN product id (goods_id), as it appears in its links. */
export const sheinGoodsIdSchema = z.string().regex(/^\d{4,20}$/, 'رقم المنتج غير صالح');
