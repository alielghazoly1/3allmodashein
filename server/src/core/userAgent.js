/**
 * A short description of the browser a session was opened from — «Chrome · Android», «Instagram · iPhone» —
 * shown in «الأجهزة المسجّل منها» so people recognise their own phone (and spot one that isn't).
 * Only family names are kept: enough to recognise a device, nothing that fingerprints it.
 *
 * Order matters: in-app browsers and Chromium variants also say "Chrome"/"Safari" in their user-agent.
 */
const BROWSERS = [
  ['Instagram', /\bInstagram\b/i],
  ['Messenger', /FBAN\/Messenger|FB_IAB\/Orca|\bMessenger\b/i],
  ['Facebook', /\bFBAN\b|\bFBAV\b|FB_IAB|\bFBIOS\b/i],
  ['TikTok', /musical_ly|BytedanceWebview|\bTikTok\b/i],
  ['Snapchat', /\bSnapchat\b/i],
  ['Samsung Internet', /\bSamsungBrowser\//i],
  ['Huawei Browser', /\bHuaweiBrowser\//i],
  ['Mi Browser', /\bMiuiBrowser\//i],
  ['Opera', /\bOPR\/|\bOPiOS\/|\bOpera\b/i],
  ['Edge', /\bEdg(?:e|A|iOS)?\//i],
  ['Firefox', /\bFirefox\/|\bFxiOS\//i],
  ['Chrome', /\bChrome\/|\bCriOS\//i],
  ['Safari', /\bVersion\/[\d.]+.*\bSafari\//i],
];

const SYSTEMS = [
  ['iPhone', /\biPhone\b|\biPod\b/i, () => 'mobile'],
  ['iPad', /\biPad\b/i, () => 'tablet'],
  ['Android', /\bAndroid\b/i, (ua) => (/\bMobile\b/i.test(ua) ? 'mobile' : 'tablet')],
  ['Windows', /\bWindows\b/i, () => 'desktop'],
  ['ChromeOS', /\bCrOS\b/i, () => 'desktop'],
  ['macOS', /\bMacintosh\b|\bMac OS X\b/i, () => 'desktop'],
  ['Linux', /\bLinux\b/i, () => 'desktop'],
];

/** → { browser, os, deviceType } — each null when unknown. */
export function describeUserAgent(userAgent = '') {
  const ua = String(userAgent).slice(0, 400);
  const browser = BROWSERS.find(([, pattern]) => pattern.test(ua))?.[0] ?? null;
  const system = SYSTEMS.find(([, pattern]) => pattern.test(ua));
  return { browser, os: system?.[0] ?? null, deviceType: system ? system[2](ua) : null };
}
