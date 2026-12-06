/**
 * The shipping address the customer writes with every order: the governorate (picked from the list), the markaz or
 * city, and the rest in detail (street, building, floor, apartment, a landmark). All three are required.
 */

/** Egypt's 27 governorates — the biggest first, then by region. */
export const EG_GOVERNORATES = Object.freeze([
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'القليوبية',
  'الشرقية',
  'الدقهلية',
  'الغربية',
  'المنوفية',
  'البحيرة',
  'كفر الشيخ',
  'دمياط',
  'بورسعيد',
  'الإسماعيلية',
  'السويس',
  'الفيوم',
  'بني سويف',
  'المنيا',
  'أسيوط',
  'سوهاج',
  'قنا',
  'الأقصر',
  'أسوان',
  'البحر الأحمر',
  'الوادي الجديد',
  'مطروح',
  'شمال سيناء',
  'جنوب سيناء',
]);

export const ADDRESS_LIMITS = Object.freeze({
  areaMin: 2,
  areaMax: 60,
  detailsMin: 8,
  detailsMax: 300,
});

export const ADDRESS_FIELDS = Object.freeze({
  governorate: 'المحافظة',
  area: 'المركز أو المدينة',
  details: 'العنوان بالتفصيل',
});

/**
 * Arabic text as people type it, made comparable: no tashkeel or tatweel, one alef, ة = ه, ى = ي.
 *   normalizeArabic('الإسماعيليّة') → 'الاسماعيليه'
 */
export function normalizeArabic(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // tashkeel and tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

const withoutAl = (word) => word.replace(/^ال(?=.)/, '');

/**
 * The governorates for what the customer typed so far — the ones with a word starting with it first ("م" → المنوفية،
 * المنيا، مطروح; "ال" is skipped), then (from 2 letters) the ones containing it. Empty → all of them.
 */
export function matchGovernorates(query) {
  const typed = withoutAl(normalizeArabic(query));
  if (!typed) return [...EG_GOVERNORATES];
  const starts = [];
  const contains = [];
  for (const name of EG_GOVERNORATES) {
    const normalized = normalizeArabic(name);
    if (normalized.split(' ').some((word) => withoutAl(word).startsWith(typed))) starts.push(name);
    else if (typed.length >= 2 && normalized.includes(typed)) contains.push(name);
  }
  return [...starts, ...contains];
}

/** The governorate typed in full, however it was spelled ("المنوفيه", "منوفية") → its name in the list, or null. */
export function findGovernorate(text) {
  const typed = withoutAl(normalizeArabic(text));
  return typed ? (EG_GOVERNORATES.find((name) => withoutAl(normalizeArabic(name)) === typed) ?? null) : null;
}

/** "الغربية — مركز طنطا" (null without an address). */
export const addressPlace = (address) => (address?.governorate ? [address.governorate, address.area].filter(Boolean).join(' — ') : null);

/**
 * The whole address as one text, ready to paste for the courier:
 *   "الغربية — مركز طنطا\nشارع الجيش، عمارة 5، الدور التالت"
 */
export const formatAddress = (address) => (address?.governorate ? [addressPlace(address), address.details].filter(Boolean).join('\n') : '');
