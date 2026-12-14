import { SHEIN_STORE } from '@3allmoda/shared';
import { ApiError } from '../../core/ApiError.js';

/**
 * Cleaning what a SHEIN data provider answers (./omkar.js, ./crawlora.js): nothing is trusted as it comes — lengths
 * are capped, links must be https, numbers must be numbers.
 */

export const errorOf = (status, message, code) => new ApiError(status, message, undefined, code);

export const list = (value) => (Array.isArray(value) ? value : []);
export const text = (value, max) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, max) : '');
export const count = (value) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? Math.max(0, Math.round(Number(value))) : null);

export const httpsUrl = (value) => {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

export const wrongCurrency = (currency) =>
  new ApiError(422, `الأسعار جاية بعملة ${text(currency, 5)} مش بالريال — لازم اللينك يكون من ${SHEIN_STORE.label}`, undefined, 'SHEIN_WRONG_STORE');

/** Sizes in a size chart's order, when SHEIN gives them in any order (XXL, XS, XL, L…). */
const SIZE_CHART = ['XXXS', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '0XL', '1XL', '2XL', '3XL', '4XL', '5XL', '6XL'];

/** Sizes in SHEIN's own order (`order`: its labels), then a size chart's, then the rest. */
export function sortByOrder(sizes, order) {
  const rank = (label) => {
    const index = order.indexOf(label);
    if (index !== -1) return index;
    const chart = SIZE_CHART.indexOf(label.toUpperCase());
    return chart !== -1 ? 1000 + chart : 2000;
  };
  return [...sizes].sort((a, b) => rank(a.label) - rank(b.label));
}
