/** Display formatters — Arabic (Egypt) wording, Latin digits, Cairo time zone. */

export const LOCALE = 'ar-EG-u-nu-latn';
export const TIME_ZONE = 'Africa/Cairo';

const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: TIME_ZONE,
});
const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: TIME_ZONE,
});
const shortDateFormat = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', timeZone: TIME_ZONE });
const moneyFormat = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EGP', maximumFractionDigits: 2 });
const sarFormat = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'SAR', maximumFractionDigits: 2 });
const numberFormat = new Intl.NumberFormat(LOCALE);
const rateFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
const compactMoneyFormat = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EGP',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const compactNumberFormat = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });
const relativeFormat = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

const toDate = (value) => (value instanceof Date ? value : new Date(value));
const isValidDate = (value) => value != null && !Number.isNaN(toDate(value).getTime());

export const formatDateTime = (value) => (isValidDate(value) ? dateTimeFormat.format(toDate(value)) : '—');
export const formatDate = (value) => (isValidDate(value) ? dateFormat.format(toDate(value)) : '—');
export const formatShortDate = (value) => (isValidDate(value) ? shortDateFormat.format(toDate(value)) : '—');
export const formatMoney = (value) => (value == null || Number.isNaN(Number(value)) ? '—' : moneyFormat.format(value));
export const formatNumber = (value) => numberFormat.format(Number(value) || 0);
/** An order's price on SHEIN, in Saudi riyals: 1250 → "‏1,250.00 ر.س.‏" */
export const formatSar = (value) => (value == null || Number.isNaN(Number(value)) ? '—' : sarFormat.format(value));

/** One Saudi riyal in pounds: 13.5 → "١٣٫٥ ج.م" */
export const formatRate = (value) => (value == null || Number.isNaN(Number(value)) ? '—' : `${rateFormat.format(value)} ج.م`);

/** Full amount below 100K, compact above (1.2 مليون ج.م.) — for stat tiles. */
export const formatMoneyCompact = (value) =>
  Math.abs(Number(value) || 0) < 100_000 ? formatMoney(Number(value) || 0) : compactMoneyFormat.format(value);

/** 12500 → "12.5 ألف" — for chart axes. */
export const formatNumberCompact = (value) => compactNumberFormat.format(Number(value) || 0);

const UNITS = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

/** "منذ 5 دقائق", "أمس" … */
export function formatRelative(value, now = Date.now()) {
  if (!isValidDate(value)) return '—';
  const seconds = Math.round((toDate(value).getTime() - now) / 1000);
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relativeFormat.format(Math.round(seconds / size), unit);
  }
  return 'الآن';
}

/** Date → "YYYY-MM-DD" in Cairo time (used to bucket stats per day). */
export function cairoDayKey(value) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(toDate(value));
}

const DAY_MS = 24 * 60 * 60 * 1000;
const offsetFormat = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, timeZoneName: 'longOffset' });

/** Minutes Cairo is ahead of UTC at `date` (Egypt has summer time, so it changes during the year). */
function cairoOffsetMinutes(date) {
  const name = offsetFormat.formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? '';
  const match = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === '-' ? -minutes : minutes;
}

/**
 * Midnight in Cairo, `daysAgo` days before today, as a real instant — the same on the server and in any browser.
 *   cairoStartOfDay()  → today 00:00 Cairo ("النهارده")
 *   cairoStartOfDay(6) → the start of the last 7 days
 */
export function cairoStartOfDay(daysAgo = 0, now = Date.now()) {
  // step back from noon, so a summer-time change can never land on the wrong day
  const noon = new Date(`${cairoDayKey(now)}T12:00:00Z`).getTime() - daysAgo * DAY_MS;
  const utcMidnight = new Date(`${new Date(noon).toISOString().slice(0, 10)}T00:00:00Z`);
  return new Date(utcMidnight.getTime() - cairoOffsetMinutes(utcMidnight) * 60_000);
}

/** ['2026-11-27', …, today] — the last `days` calendar days in Cairo, oldest first. */
export function lastCairoDays(days, now = Date.now()) {
  const today = new Date(`${cairoDayKey(now)}T12:00:00Z`).getTime();
  return Array.from({ length: days }, (_, i) => new Date(today - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10));
}

const hourFormat = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', timeZone: 'UTC' });

/** 0–23 → "12 ص", "9 ص", "3 م" (an hour of the day, for charts). */
export const formatHour = (hour) => hourFormat.format(Date.UTC(2026, 0, 1, hour));

const timeFormat = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit', timeZone: TIME_ZONE });

/** "3:45 م" */
export const formatTime = (value) => (isValidDate(value) ? timeFormat.format(toDate(value)) : '—');

/** Chat day separators: "النهارده" / "امبارح" / "12 مارس 2026". */
export function formatDayLabel(value, now = Date.now()) {
  if (!isValidDate(value)) return '—';
  const day = cairoDayKey(value);
  if (day === cairoDayKey(now)) return 'النهارده';
  if (day === cairoDayKey(now - 86_400_000)) return 'امبارح';
  return formatDate(value);
}

/** 65.4 → "1:05" (voice notes). */
export function formatDuration(seconds) {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Counting in Arabic — one and two have their own words, 3–10 take the plural, 11 and more the singular:
 *   formatCount(1, VISITS) → "زيارة واحدة" · 2 → "زيارتين" · 5 → "5 زيارات" · 12 → "12 زيارة" · 0 → zero ?? "0 زيارة"
 */
export function formatCount(count, { zero, one, two, few, many }) {
  const n = Math.max(0, Math.round(Number(count) || 0));
  if (n === 0 && zero) return zero;
  if (n === 1) return one;
  if (n === 2) return two;
  return `${formatNumber(n)} ${n >= 3 && n <= 10 ? few : many}`;
}

const MINUTES = { one: 'دقيقة', two: 'دقيقتين', few: 'دقايق', many: 'دقيقة' };
const HOURS = { one: 'ساعة', two: 'ساعتين', few: 'ساعات', many: 'ساعة' };
/** formatCount(n, DAYS) → "يوم", "يومين", "5 أيام", "12 يوم" */
export const DAYS = Object.freeze({ one: 'يوم', two: 'يومين', few: 'أيام', many: 'يوم' });

/**
 * How long something has been waiting, in its largest unit: "5 دقايق", "3 ساعات", "يومين" (for «بقاله…»).
 * formatTimeSpent is the exact time spent on the site ("ساعة و 15 دقيقة").
 */
export function formatWaited(ms) {
  const minutes = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 60_000) : 0;
  if (minutes < 1) return 'أقل من دقيقة';
  if (minutes < 60) return formatCount(minutes, MINUTES);
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? formatCount(hours, HOURS) : formatCount(Math.floor(hours / 24), DAYS);
}

/**
 * Time spent, in words: 40 → "أقل من دقيقة", 150 → "دقيقتين", 4500 → "ساعة و 15 دقيقة".
 * (formatDuration is the "1:05" clock of a voice note.)
 */
export function formatTimeSpent(seconds) {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds / 60) : 0;
  if (total < 1) return 'أقل من دقيقة';
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const minutesText = minutes ? formatCount(minutes, MINUTES) : '';
  if (!hours) return minutesText;
  const hoursText = formatCount(hours, HOURS);
  return minutes ? `${hoursText} و ${minutesText}` : hoursText;
}

/** 1536000 → "1.5 ميجا" */
export function formatBytes(bytes) {
  if (!bytes) return '0';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} كيلو`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ميجا`;
}
