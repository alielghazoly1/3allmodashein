/**
 * Customer tracking rules shared by the API, the customer site and the dashboard:
 * where a visitor came from (WhatsApp, Instagram…), how «online now» and visits work, and how a place is named.
 */
import { sanitizeText } from './text.js';

/* ───────────────────────── presence & visits ───────────────────────── */

export const PRESENCE = Object.freeze({
  /** A signed-in page that is on screen and in use tells the server so this often (nothing while hidden or idle). */
  beatMs: 2 * 60_000,
  /** …and counts as «online» this long after each beat — so a phone that dies without saying goodbye drops off soon. */
  leaseMs: 3 * 60_000,
  /** Beats closer together than this (several tabs on one device) write nothing to the database. */
  renewAfterMs: 60_000,
  /** No touch, click, key or scroll for this long → «away», even with the page still open. */
  idleAfterMs: 10 * 60_000,
  /** A gap this long between two moments of activity starts a new visit (the usual analytics definition). */
  newVisitAfterMs: 30 * 60_000,
  /** Visits are kept this many days; the total number of visits is kept forever. */
  historyDays: 180,
});

/* ───────────────────────── traffic sources ───────────────────────── */

/** Where a customer came from. The order is the order the dashboard lists them in. */
export const TRAFFIC_CHANNELS = Object.freeze([
  'whatsapp',
  'instagram',
  'facebook',
  'messenger',
  'tiktok',
  'snapchat',
  'telegram',
  'youtube',
  'x',
  'threads',
  'google',
  'email',
  'referral',
  'other',
  'direct',
]);

/** Customers who signed up before tracking started have no source: they are listed as «unknown». */
export const UNKNOWN_CHANNEL = 'unknown';

export const CHANNEL_META = Object.freeze({
  whatsapp: { label: 'واتساب' },
  instagram: { label: 'إنستجرام' },
  facebook: { label: 'فيسبوك' },
  messenger: { label: 'ماسنجر' },
  tiktok: { label: 'تيك توك' },
  snapchat: { label: 'سناب شات' },
  telegram: { label: 'تيليجرام' },
  youtube: { label: 'يوتيوب' },
  x: { label: 'X (تويتر)' },
  threads: { label: 'ثريدز' },
  google: { label: 'جوجل' },
  email: { label: 'الإيميل' },
  referral: { label: 'موقع تاني', hint: 'ضغط على لينك الموقع من صفحة على النت' },
  other: { label: 'مصدر تاني', hint: 'لينك تتبع باسم مخصوص (حملة، إنفلونسر…)' },
  direct: {
    label: 'مباشر',
    hint: 'فتح الموقع من غير ما يبان جاي منين: كتب اللينك بنفسه، أو فتحه من تطبيق مش بيقول (زي واتساب ساعات)',
  },
  [UNKNOWN_CHANNEL]: { label: 'مش معروف', hint: 'اتسجّل قبل ما نبدأ نعرف العملاء جايين منين' },
});

/** How we know the source — shown so the team can trust it. */
export const SOURCE_EVIDENCE = Object.freeze({
  link: 'من اللينك نفسه (لينك تتبع)',
  ad: 'ضغط على إعلان',
  app: 'فتح الموقع من جوه التطبيق',
  referrer: 'من الصفحة اللي جه منها',
  none: 'مفيش حاجة بتقول جاي منين',
});
export const SOURCE_EVIDENCE_LIST = Object.freeze(Object.keys(SOURCE_EVIDENCE));

/** utm_medium values used in our tracking links (anything else is shown as typed). */
export const MEDIUM_LABELS = Object.freeze({
  bio: 'لينك البايو',
  story: 'ستوري',
  stories: 'ستوري',
  status: 'الحالة',
  chat: 'الشات',
  dm: 'الرسايل',
  group: 'جروب',
  broadcast: 'رسالة جماعية',
  post: 'بوست',
  reel: 'ريلز',
  reels: 'ريلز',
  live: 'لايف',
  comment: 'كومنت',
  qr: 'QR كود',
  ad: 'إعلان',
  ads: 'إعلان',
  paid: 'إعلان',
  cpc: 'إعلان',
});

export const mediumLabel = (medium) => (medium ? (MEDIUM_LABELS[String(medium).toLowerCase()] ?? medium) : null);

export const channelLabel = (channel, label) =>
  channel === 'other' && label ? label : (CHANNEL_META[channel] ?? CHANNEL_META[UNKNOWN_CHANNEL]).label;

const ALIASES = new Map(
  Object.entries({
    whatsapp: ['whatsapp', 'wa', 'whats', 'whatsapp_business', 'wa_business', 'واتساب', 'واتس'],
    instagram: ['instagram', 'ig', 'insta', 'انستجرام', 'إنستجرام', 'انستا'],
    facebook: ['facebook', 'fb', 'meta', 'فيسبوك', 'فيس'],
    messenger: ['messenger', 'fb_messenger', 'ماسنجر'],
    tiktok: ['tiktok', 'tik_tok', 'tt', 'تيك_توك', 'تيكتوك'],
    snapchat: ['snapchat', 'snap', 'sc', 'سناب', 'سناب_شات'],
    telegram: ['telegram', 'tg', 'تيليجرام', 'تليجرام'],
    youtube: ['youtube', 'yt', 'يوتيوب'],
    x: ['x', 'twitter', 'تويتر'],
    threads: ['threads'],
    google: ['google', 'google_maps', 'gmb', 'جوجل'],
    email: ['email', 'e-mail', 'mail', 'gmail', 'newsletter'],
  }).flatMap(([channel, names]) => names.map((name) => [name, channel])),
);

/** "Instagram", "ig", "l.instagram.com", "واتساب" → the channel (or null). */
function channelFromName(value) {
  const name = String(value).trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (ALIASES.has(name)) return ALIASES.get(name);
  for (const part of name.split('.')) if (ALIASES.has(part)) return ALIASES.get(part);
  return null;
}

/** Sites that link to us → channel. Order matters (mail.google.com is e-mail, not Google search). */
const HOSTS = [
  [/(^|\.)(mail\.google\.com|outlook\.(live|office)\.com|mail\.yahoo\.com)$/, 'email'],
  [/(^|\.)(whatsapp\.(com|net)|wa\.me)$/, 'whatsapp'],
  [/(^|\.)(instagram\.com|ig\.me)$/, 'instagram'],
  [/(^|\.)(messenger\.com|m\.me)$/, 'messenger'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)snapchat\.com$/, 'snapchat'],
  [/(^|\.)(t\.me|telegram\.(org|me))$/, 'telegram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'x'],
  [/(^|\.)threads\.(net|com)$/, 'threads'],
  [/(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/, 'google'],
];

/** Android apps that open links in the browser tell it who they are: android-app://com.whatsapp/ */
const ANDROID_APPS = {
  'com.whatsapp': 'whatsapp',
  'com.whatsapp.w4b': 'whatsapp',
  'com.instagram.android': 'instagram',
  'com.instagram.barcelona': 'threads',
  'com.facebook.katana': 'facebook',
  'com.facebook.lite': 'facebook',
  'com.facebook.orca': 'messenger',
  'com.facebook.mlite': 'messenger',
  'com.zhiliaoapp.musically': 'tiktok',
  'com.zhiliaoapp.musically.go': 'tiktok',
  'com.ss.android.ugc.trill': 'tiktok',
  'com.snapchat.android': 'snapchat',
  'org.telegram.messenger': 'telegram',
  'org.telegram.messenger.web': 'telegram',
  'org.thunderdog.challegram': 'telegram',
  'com.google.android.youtube': 'youtube',
  'com.twitter.android': 'x',
  'com.google.android.gm': 'email',
  'com.google.android.googlequicksearchbox': 'google',
};

/** In-app browsers (the page opened inside Instagram, Facebook, TikTok…) say so in their user-agent. */
const IN_APP_BROWSERS = [
  [/\bInstagram\b/i, 'instagram'],
  [/\bBarcelona\b/, 'threads'],
  [/FBAN\/Messenger|FB_IAB\/(Orca|MESSENGER)|\bMessenger(Lite)?ForiOS\b/i, 'messenger'],
  [/\bFBAN\b|\bFBAV\b|FB_IAB|\bFBIOS\b/i, 'facebook'],
  [/musical_ly|BytedanceWebview|\btrill_\d|\bTikTok\b/i, 'tiktok'],
  [/\bSnapchat\b/i, 'snapchat'],
  [/\bTelegram\b/i, 'telegram'],
  [/\bTwitter(Android)?\b/i, 'x'],
  [/\bWhatsApp\b/i, 'whatsapp'],
  [/\bGSA\/\d/, 'google'],
];

/** Click ids platforms add to links: [query parameter, channel (null = Facebook or Instagram), evidence]. */
const CLICK_IDS = [
  ['gclid', 'google', 'ad'],
  ['gbraid', 'google', 'ad'],
  ['wbraid', 'google', 'ad'],
  ['ttclid', 'tiktok', 'ad'],
  ['sccid', 'snapchat', 'ad'],
  ['twclid', 'x', 'ad'],
  ['igshid', 'instagram', 'link'],
  ['igsh', 'instagram', 'link'],
  ['fbclid', null, 'link'],
];

const PAID_MEDIUM = /^(cpc|ppc|paid|paid_?social|ads?|sponsored|boost(ed)?)$/i;

/** Query parameters that only say where the visitor came from — removed from the address bar once read. */
export const TRACKING_PARAMS = Object.freeze([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'src',
  ...CLICK_IDS.map(([param]) => param),
  'msclkid',
]);

const cleanParam = (value, max = 60) => (value == null ? undefined : sanitizeText(String(value)).slice(0, max) || undefined);

const compact = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined && value !== null));

/** The page that sent the visitor: { channel?, host } — null when there is none or it is our own site. */
function parseReferrer(referrer, ownHost) {
  let url;
  try {
    url = new URL(referrer);
  } catch {
    return null;
  }
  if (url.protocol === 'android-app:') {
    const app = url.hostname.toLowerCase();
    return { channel: ANDROID_APPS[app] ?? null, host: app.slice(0, 120) };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (!host || host === String(ownHost ?? '').toLowerCase().replace(/^www\./, '')) return null;
  return { channel: HOSTS.find(([pattern]) => pattern.test(host))?.[1] ?? null, host: host.slice(0, 120) };
}

/**
 * Where a visit came from — read by the customer site when a page opens:
 *   detectTrafficSource({ url: location.href, referrer: document.referrer, userAgent: navigator.userAgent })
 *   → { channel: 'instagram', via: 'app', medium?, campaign?, label?, referrer? }
 * In order of reliability: a tracking link (?utm_source= / ?src=), a click id added by the platform, the app's own
 * in-app browser, the page that linked here. Nothing → 'direct'.
 */
export function detectTrafficSource({ url = '', referrer = '', userAgent = '' } = {}) {
  let page = null;
  try {
    page = new URL(url);
  } catch {
    // no landing URL — the referrer and the browser can still tell
  }
  const params = new Map();
  page?.searchParams.forEach((value, key) => {
    const name = key.toLowerCase();
    if (!params.has(name)) params.set(name, value);
  });

  const medium = cleanParam(params.get('utm_medium'));
  const campaign = cleanParam(params.get('utm_campaign'), 80);
  const paid = Boolean(medium && PAID_MEDIUM.test(medium));
  const ref = parseReferrer(referrer, page?.hostname);
  const app = IN_APP_BROWSERS.find(([pattern]) => pattern.test(String(userAgent)))?.[1];
  const extra = { medium, campaign, referrer: ref?.host };

  const named = cleanParam(params.get('utm_source') ?? params.get('src'));
  if (named) {
    const channel = channelFromName(named);
    return compact({ channel: channel ?? 'other', via: paid ? 'ad' : 'link', label: channel ? undefined : named, ...extra });
  }

  const click = CLICK_IDS.find(([param]) => params.has(param));
  if (click) {
    const [, channel, via] = click;
    const metaApp = app === 'instagram' || ref?.channel === 'instagram' ? 'instagram' : 'facebook';
    return compact({ channel: channel ?? metaApp, via: paid ? 'ad' : via, ...extra });
  }

  if (app) return compact({ channel: app, via: 'app', ...extra });
  if (ref) return compact({ channel: ref.channel ?? 'referral', via: 'referrer', label: ref.channel ? undefined : ref.host, ...extra });
  return compact({ channel: 'direct', via: 'none', medium, campaign });
}

/* ───────────────────────── tracking links ───────────────────────── */

/** Ready-made links for the places the shop shares its site — each visit through them is attributed exactly. */
export const TRACKING_LINKS = Object.freeze([
  { channel: 'whatsapp', medium: 'chat', title: 'واتساب — الشات والجروبات' },
  { channel: 'whatsapp', medium: 'status', title: 'واتساب — الحالة' },
  { channel: 'instagram', medium: 'bio', title: 'إنستجرام — لينك البايو' },
  { channel: 'instagram', medium: 'story', title: 'إنستجرام — الستوري' },
  { channel: 'instagram', medium: 'dm', title: 'إنستجرام — الرسايل' },
  { channel: 'facebook', medium: 'post', title: 'فيسبوك — الصفحة والبوستات' },
  { channel: 'tiktok', medium: 'bio', title: 'تيك توك — لينك البايو' },
]);

/** https://site/ + { channel: 'instagram', medium: 'story', campaign: 'عرض العيد' } → the tracking link. */
export function trackingLink(siteUrl, { channel, medium, campaign }) {
  const url = new URL(siteUrl);
  url.searchParams.set('utm_source', channel);
  if (medium) url.searchParams.set('utm_medium', medium);
  const name = cleanParam(campaign, 80);
  if (name) url.searchParams.set('utm_campaign', name);
  return url.toString();
}

/* ───────────────────────── places ───────────────────────── */

/** Egypt's governorates by their ISO 3166-2 code (what Vercel's edge reports as the region). */
export const EG_GOVERNORATES = Object.freeze({
  C: 'القاهرة',
  GZ: 'الجيزة',
  ALX: 'الإسكندرية',
  KB: 'القليوبية',
  DK: 'الدقهلية',
  SHR: 'الشرقية',
  GH: 'الغربية',
  MNF: 'المنوفية',
  BH: 'البحيرة',
  KFS: 'كفر الشيخ',
  DT: 'دمياط',
  PTS: 'بورسعيد',
  IS: 'الإسماعيلية',
  SUZ: 'السويس',
  FYM: 'الفيوم',
  BNS: 'بني سويف',
  MN: 'المنيا',
  AST: 'أسيوط',
  SHG: 'سوهاج',
  KN: 'قنا',
  LX: 'الأقصر',
  ASN: 'أسوان',
  BA: 'البحر الأحمر',
  WAD: 'الوادي الجديد',
  MT: 'مطروح',
  SIN: 'شمال سيناء',
  JS: 'جنوب سيناء',
});

/** Common Egyptian city names as IP-location databases spell them (several spellings each). */
const EG_CITIES = new Map(
  Object.entries({
    القاهرة: ['cairo'],
    الجيزة: ['giza', 'al jizah'],
    الإسكندرية: ['alexandria', 'al iskandariyah'],
    'شبرا الخيمة': ['shubra el kheima', 'shubra al khaymah', 'shubra'],
    بورسعيد: ['port said', 'bur said'],
    السويس: ['suez', 'as suways'],
    المنصورة: ['mansoura', 'al mansurah', 'el mansoura'],
    طنطا: ['tanta'],
    أسيوط: ['asyut', 'assiut'],
    الفيوم: ['faiyum', 'fayoum', 'al fayyum'],
    الزقازيق: ['zagazig', 'az zaqaziq'],
    الإسماعيلية: ['ismailia', 'al ismailiyah'],
    أسوان: ['aswan'],
    دمنهور: ['damanhur'],
    المنيا: ['minya', 'al minya', 'el minya'],
    دمياط: ['damietta', 'dumyat'],
    الأقصر: ['luxor', 'al uqsur'],
    قنا: ['qena', 'qina'],
    سوهاج: ['sohag', 'suhaj'],
    'بني سويف': ['beni suef', 'bani suwayf'],
    'شبين الكوم': ['shibin el kom', 'shibin al kawm'],
    بنها: ['banha', 'benha'],
    'كفر الشيخ': ['kafr el sheikh', 'kafr ash shaykh'],
    'المحلة الكبرى': ['el mahalla el kubra', 'al mahallah al kubra', 'mahalla'],
    الغردقة: ['hurghada', 'al ghardaqah'],
    'شرم الشيخ': ['sharm el sheikh', 'sharm ash shaykh'],
    'مرسى مطروح': ['marsa matruh', 'mersa matruh'],
    العريش: ['arish', 'el arish', 'al arish'],
    '6 أكتوبر': ['6th of october', '6th of october city', 'sixth of october'],
    'الشيخ زايد': ['sheikh zayed', 'sheikh zayed city', 'el sheikh zayed'],
    'القاهرة الجديدة': ['new cairo', 'new cairo city'],
    'مدينة نصر': ['nasr city'],
    'مصر الجديدة': ['heliopolis'],
    المعادي: ['maadi', 'al maadi'],
    حلوان: ['helwan', 'hulwan'],
    العبور: ['obour', 'el obour', 'al ubur'],
    'العاشر من رمضان': ['10th of ramadan', '10th of ramadan city'],
  }).flatMap(([arabic, names]) => names.map((name) => [name, arabic])),
);

const cityKey = (city) =>
  String(city)
    .toLowerCase()
    .replace(/[-'’.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(['ar'], { type: 'region' });
  } catch {
    return null;
  }
})();

export function countryName(code) {
  if (!code) return null;
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * { city: 'Nasr City', region: 'C', country: 'EG' } → "مدينة نصر، القاهرة"
 * { city: 'Riyadh', country: 'SA' } → "Riyadh، السعودية". IP locations are approximate (often the mobile network's city).
 */
export function formatPlace({ city, region, country } = {}) {
  if (!city && !region && !country) return null;
  const inEgypt = country === 'EG';
  const cityName = city ? (inEgypt ? (EG_CITIES.get(cityKey(city)) ?? city) : city) : null;
  const regionName = inEgypt && region ? (EG_GOVERNORATES[region] ?? null) : null;
  const parts = [cityName, regionName !== cityName ? regionName : null, inEgypt && (cityName || regionName) ? null : countryName(country)];
  return parts.filter(Boolean).join('، ') || null;
}

/* ───────────────────────── devices ───────────────────────── */

/** formatCount(n, VISITS) → "زيارة واحدة", "زيارتين", "5 زيارات", "12 زيارة" */
export const VISITS = Object.freeze({ zero: 'مفيش زيارات', one: 'زيارة واحدة', two: 'زيارتين', few: 'زيارات', many: 'زيارة' });

export const DEVICE_KINDS = Object.freeze(['phone', 'tablet', 'desktop', 'tv', 'other']);

export const DEVICE_KIND_LABELS = Object.freeze({ phone: 'موبايل', tablet: 'تابلت', desktop: 'كمبيوتر', tv: 'شاشة', other: 'جهاز' });

/** { brand: 'Samsung', model: 'Galaxy A52' } → "Samsung Galaxy A52"; an iPhone from Safari is just "iPhone". */
export function deviceName(device) {
  if (!device) return null;
  const { brand, model, type, os } = device;
  if (model) return brand && !model.toLowerCase().startsWith(brand.toLowerCase()) && brand !== 'Apple' ? `${brand} ${model}` : model;
  if (brand) return brand === 'Apple' && type === 'desktop' ? 'Mac' : brand;
  if (type === 'desktop' && os) return `كمبيوتر ${os}`;
  return DEVICE_KIND_LABELS[type] ?? null;
}

/** "Android 14 · Chrome 131" / "iOS 18.1 · متصفح Instagram" */
export function deviceSoftware(device) {
  if (!device) return null;
  const os = [device.os, device.osVersion].filter(Boolean).join(' ');
  const browser = device.app ? `متصفح ${device.app}` : [device.browser, device.browserVersion].filter(Boolean).join(' ');
  return [os, browser].filter(Boolean).join(' · ') || null;
}
