/**
 * Egyptian mobile numbers.
 * Accepts every way people type them — 01012345678, 1012345678, +201012345678,
 * 00201012345678, with spaces/dashes, or with Arabic digits (٠١٠١٢٣٤٥٦٧٨) —
 * and stores one canonical E.164 form: +201012345678.
 */

const NATIONAL_MOBILE = /^1[0125]\d{8}$/; // 10, 11, 12, 15 prefixes

/** ٠١٢ / ۰۱۲ → 012 */
export function toLatinDigits(value) {
  return String(value ?? '').replace(/[٠-٩۰-۹]/g, (d) =>
    String(d.charCodeAt(0) & 0xf),
  );
}

/** Returns "+20XXXXXXXXXX" or null when the input is not a valid Egyptian mobile number. */
export function normalizeEgyptianPhone(value) {
  let digits = toLatinDigits(value).replace(/\D/g, '');
  digits = digits.replace(/^(?:00)?20(?=0?1[0125]\d{8}$)/, ''); // drop country code
  digits = digits.replace(/^0(?=1[0125]\d{8}$)/, ''); // drop trunk zero
  return NATIONAL_MOBILE.test(digits) ? `+20${digits}` : null;
}

export const isValidEgyptianPhone = (value) => normalizeEgyptianPhone(value) !== null;

/** +201012345678 → 01012345678 */
export function toLocalPhone(e164) {
  const value = String(e164 ?? '');
  return value.startsWith('+20') ? `0${value.slice(3)}` : value;
}

/** +201012345678 → 010 1234 5678 */
export function formatPhone(e164) {
  const local = toLocalPhone(e164);
  return /^01\d{9}$/.test(local) ? `${local.slice(0, 3)} ${local.slice(3, 7)} ${local.slice(7)}` : local;
}

/** WhatsApp click-to-chat link, optionally with a pre-filled message. */
export function whatsappLink(e164, message) {
  const number = String(e164 ?? '').replace(/\D/g, '');
  return `https://wa.me/${number}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
}
