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

/** "الغربية — مركز طنطا" (null without an address). */
export const addressPlace = (address) => (address?.governorate ? [address.governorate, address.area].filter(Boolean).join(' — ') : null);

/**
 * The whole address as one text, ready to paste for the courier:
 *   "الغربية — مركز طنطا\nشارع الجيش، عمارة 5، الدور التالت"
 */
export const formatAddress = (address) => (address?.governorate ? [addressPlace(address), address.details].filter(Boolean).join('\n') : '');
