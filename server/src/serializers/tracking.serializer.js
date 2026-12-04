/**
 * What the team sees about a customer's visits and devices (services/presence.js).
 * Never sent to customers. No IP address and no user-agent string — the readable device and an approximate place.
 */

const pick = (object, keys) =>
  Object.fromEntries(keys.filter((key) => object?.[key] != null && object[key] !== '').map((key) => [key, object[key]]));

const DEVICE_FIELDS = ['type', 'brand', 'model', 'os', 'osVersion', 'browser', 'browserVersion', 'app'];
const SOURCE_FIELDS = ['channel', 'via', 'label', 'medium', 'campaign', 'referrer', 'landing'];
const PLACE_FIELDS = ['city', 'region', 'country'];

/** Sessions opened before devices were read in detail only have the short labels of «الأجهزة المسجّل منها». */
const LEGACY_TYPES = { mobile: 'phone', tablet: 'tablet', desktop: 'desktop' };

export const toAdminDevice = (device) => {
  const fields = pick(device, DEVICE_FIELDS);
  return Object.keys(fields).length ? fields : null;
};

const toPlace = (doc) => {
  const fields = pick(doc, PLACE_FIELDS);
  return Object.keys(fields).length ? fields : null;
};

export const toAdminSource = (source) => (source?.channel ? { ...pick(source, SOURCE_FIELDS), firstSeenAt: source.firstSeenAt ?? null } : null);

/** One signed-in device of the customer. */
export const toAdminCustomerDevice = (session, now = Date.now()) => ({
  id: String(session._id),
  device:
    toAdminDevice(session.device) ??
    toAdminDevice({ type: LEGACY_TYPES[session.deviceType], os: session.os === 'iPhone' ? 'iOS' : session.os, browser: session.browser }),
  place: toPlace(session),
  signedInAt: session.createdAt,
  lastActiveAt: session.lastActiveAt ?? session.lastSeenAt,
  online: session.onlineUntil?.getTime() > now,
  onlineUntil: session.onlineUntil ?? null,
});

/** One visit; `liveVisits`: ids of visits whose device is online right now. */
export const toAdminVisit = (visit, liveVisits = new Set()) => ({
  id: String(visit._id),
  startedAt: visit.startedAt,
  lastActiveAt: visit.lastActiveAt,
  durationSec: Math.max(0, Math.round((visit.lastActiveAt - visit.startedAt) / 1000)),
  source: pick(visit, SOURCE_FIELDS),
  device: toAdminDevice(visit.device),
  place: toPlace(visit),
  live: liveVisits.has(String(visit._id)),
});
