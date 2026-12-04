import { createHash } from 'node:crypto';
import { logger } from '../config/logger.js';

/**
 * The device behind a browser — «Samsung Galaxy A52 · Android 14 · Chrome 131», «iPhone 13 · iOS 17.5 · Instagram» —
 * from its user-agent plus the client hints Chromium browsers give the page (navigator.userAgentData): since 2023
 * Chrome on Android hides the phone model from the user-agent, the hints are the only place it is still found.
 *
 * node-device-detector (the Matomo device database, MIT) turns model codes into names (SM-A525F → Galaxy A52).
 * Its database is big, so it is loaded the first time a device must be read — never on other requests.
 */

let loading;
function loadDetector() {
  loading ??= Promise.all([import('node-device-detector'), import('node-device-detector/client-hints.js')]).then(
    ([{ default: DeviceDetector }, { default: ClientHints }]) => ({
      detector: new DeviceDetector({ clientIndexes: true, deviceIndexes: true, osIndexes: true, maxUserAgentSize: 500 }),
      clientHints: new ClientHints(),
    }),
  );
  return loading;
}

/** Fingerprint of what a device was read from: read it again only when this changes (a new browser version…). */
export function deviceKey(userAgent, hints) {
  const parts = [userAgent, hints?.model, hints?.platformVersion, hints?.fullVersionList?.map((item) => item.version).join()];
  return createHash('sha256').update(JSON.stringify(parts)).digest('base64url').slice(0, 16);
}

const TYPES = {
  smartphone: 'phone',
  phablet: 'phone',
  'feature phone': 'phone',
  tablet: 'tablet',
  desktop: 'desktop',
  tv: 'tv',
  'smart display': 'tv',
  console: 'tv',
};

const OS_NAMES = { Mac: 'macOS', 'GNU/Linux': 'Linux', 'Chrome OS': 'ChromeOS' };

const BROWSER_NAMES = {
  'Chrome Mobile': 'Chrome',
  'Chrome Mobile iOS': 'Chrome',
  'Chrome Webview': 'Chrome',
  'Mobile Safari': 'Safari',
  'Samsung Browser': 'Samsung Internet',
  'Microsoft Edge': 'Edge',
  'Firefox Mobile': 'Firefox',
  'Firefox iOS': 'Firefox',
  'Opera Mobile': 'Opera',
  'Huawei Browser Mobile': 'Huawei Browser',
  'MIUI Browser': 'Mi Browser',
};

/** "14.0.0" → "14", "131.0.6778.135" → "131", "18.1" → "18.1" */
const shortVersion = (version) => (String(version ?? '').match(/^\d+(\.[1-9]\d*)?/)?.[0] ?? '') || undefined;

const text = (value, max) => (value ? String(value).trim().slice(0, max) || undefined : undefined);

function normalize({ os = {}, client = {}, device = {} }) {
  const osName = OS_NAMES[os.name] ?? os.name;
  const inApp = client.type === 'mobile app';
  let type = TYPES[device.type];
  if (!type && ['Android', 'iOS'].includes(osName)) type = 'phone';
  if (!type && ['Windows', 'macOS', 'Linux', 'ChromeOS'].includes(osName)) type = 'desktop';

  return Object.fromEntries(
    Object.entries({
      type: type ?? 'other',
      brand: text(device.brand, 40),
      model: text(device.model, 80),
      os: text(osName, 40),
      osVersion: text(shortVersion(os.version), 20),
      browser: inApp ? undefined : text(BROWSER_NAMES[client.name] ?? client.name, 40),
      browserVersion: inApp ? undefined : text(shortVersion(client.version), 20),
      app: inApp ? text(client.name, 40) : undefined,
    }).filter(([, value]) => value !== undefined),
  );
}

/**
 * → { type, brand?, model?, os?, osVersion?, browser?, browserVersion?, app? } — or null if it can't be read.
 * Never throws: knowing the phone is a nice-to-have, never a reason to fail a request.
 */
export async function detectDevice(userAgent, hints) {
  try {
    const { detector, clientHints } = await loadDetector();
    const parsedHints = hints ? clientHints.parse(hints, {}) : undefined;
    return normalize(detector.detect(String(userAgent ?? '').slice(0, 500), parsedHints));
  } catch (err) {
    logger.warn({ err }, 'Could not read the device');
    return null;
  }
}
