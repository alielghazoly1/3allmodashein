import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Session } from '../models/Session.js';
import { Customer } from '../models/Customer.js';
import { Admin } from '../models/Admin.js';
import { describeUserAgent } from './userAgent.js';

/**
 * Sessions — how a signed-in browser is recognised.
 *
 * • The browser keeps one random token in an httpOnly cookie: JavaScript (and so any injected
 *   script) can never read it, it only travels over HTTPS in production, SameSite blocks other sites
 *   from using it, and the `__Host-` prefix locks it to this exact domain.
 * • The token is "<session id>.<256-bit secret>". The database keeps only an HMAC of the secret,
 *   so even a full copy of the database can't be used to sign in.
 * • Every device has its own session: it is listed in «الأجهزة المسجّل منها» and can be signed out
 *   on its own. Logging out deletes it on the server (an old copy of the cookie becomes useless), and
 *   a password change / a disabled account ends every session at once (tokenVersion).
 *
 * Customers stay signed in: their session slides — each day they use the site it moves another
 * CUSTOMER_SESSION_DAYS forward — so a phone never sees the login page again unless they log out.
 * Team sessions end ADMIN_SESSION_HOURS after login.
 *
 * The cookie's value never changes while a session lives (renewing only moves its expiry), so parallel
 * requests, several open tabs or a response lost on a weak mobile network can't leave a browser holding
 * a token the server no longer accepts — the classic way "remember me" logins randomly break.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const SESSION_LIMITS = Object.freeze({
  /** A sliding session is pushed forward at most once a day (one small write + a fresh cookie). */
  renewEveryMs: DAY,
  /** «Last active» is refreshed at most this often. */
  touchEveryMs: 10 * 60 * 1000,
  /** Signed-in devices per account — the least recently used ones are signed out beyond this. */
  maxPerAccount: 20,
});

/** `__Host-` (exact host, HTTPS, path /) when possible; `__Secure-` when the cookie must be shared with a parent domain. */
export function sessionCookieName(base, { secure = env.cookieSecure, domain = env.COOKIE_DOMAIN } = {}) {
  if (!secure) return base;
  return domain ? `__Secure-${base}` : `__Host-${base}`;
}

const POLICIES = Object.freeze({
  customer: {
    cookie: sessionCookieName('session'),
    model: Customer,
    secret: env.JWT_CUSTOMER_SECRET,
    maxAgeMs: env.CUSTOMER_SESSION_DAYS * DAY,
    sliding: true,
  },
  admin: {
    cookie: sessionCookieName('admin_session'),
    model: Admin,
    secret: env.JWT_ADMIN_SECRET,
    maxAgeMs: env.ADMIN_SESSION_HOURS * HOUR,
    sliding: false,
  },
});

/* ───────────── token ───────────── */

const TOKEN_PATTERN = /^([a-f\d]{24})\.([\w-]{43})$/;

/** A key used for nothing else, derived from the configured secret. */
const deriveKey = (secret) => createHmac('sha256', secret).update('3allmodashein/session-token/v1').digest();
const KEYS = Object.freeze({ customer: deriveKey(POLICIES.customer.secret), admin: deriveKey(POLICIES.admin.secret) });

const hashSecret = (kind, secret) => createHmac('sha256', KEYS[kind]).update(secret).digest('base64url');

function parseToken(value) {
  const match = typeof value === 'string' ? TOKEN_PATTERN.exec(value) : null;
  return match ? { id: match[1], secret: match[2] } : null;
}

function sameHash(a = '', b = '') {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/* ───────────── cookie ───────────── */

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: env.COOKIE_SAMESITE,
  path: '/',
  priority: 'high', // the last cookie a browser would drop when it runs out of room
  ...(env.COOKIE_DOMAIN && { domain: env.COOKIE_DOMAIN }),
});

const setSessionCookie = (res, kind, token, maxAgeMs) => res.cookie(POLICIES[kind].cookie, token, { ...cookieOptions(), maxAge: maxAgeMs });
const clearSessionCookie = (res, kind) => res.clearCookie(POLICIES[kind].cookie, cookieOptions());

/* ───────────── the device ───────────── */

/**
 * Where the request comes from, read from Vercel's edge (the network's location — approximate, never GPS).
 * Customers: the country only — the shop only needs to know they are in Egypt, so their city is never kept.
 * Team members also keep the city and governorate, to spot a sign-in that isn't theirs on their account page.
 * Only where these headers can be believed (env.trustGeoHeaders): anywhere else they could be typed by anyone.
 */
export function requestLocation(req, kind = 'customer') {
  if (!env.trustGeoHeaders) return {};
  const country = req.get('x-vercel-ip-country');
  const place = /^[A-Z]{2}$/.test(country ?? '') ? { country } : {};
  if (kind !== 'admin') return place;

  const region = req.get('x-vercel-ip-country-region');
  let city;
  try {
    city = decodeURIComponent(req.get('x-vercel-ip-city') ?? '').trim().slice(0, 60) || undefined;
  } catch {
    city = undefined;
  }
  return { ...place, ...(/^[A-Z0-9]{1,3}$/.test(region ?? '') && { region }), ...(city && { city }) };
}

/** Customer sessions from before «country only» may still hold a city: removed the next time they are touched. */
const FORGET_PRECISE_PLACE = Object.freeze({ city: 1, region: 1 });

function describeRequest(req, kind) {
  const userAgent = String(req.get('user-agent') ?? '').slice(0, 400);
  const { browser, os, deviceType } = describeUserAgent(userAgent);
  return {
    ip: req.ip,
    userAgent,
    ...(browser && { browser }),
    ...(os && { os }),
    ...(deviceType && { deviceType }),
    ...requestLocation(req, kind),
  };
}

/* ───────────── public API ───────────── */

/**
 * Signs the browser in as `account`: a brand-new session and token (never reusing the one the
 * browser had — no session fixation). `expiresAt` is only used to carry over an older login's end.
 */
export async function startSession(req, res, kind, account, { expiresAt } = {}) {
  await endSession(req, res, kind, { keepCookie: true });

  const now = Date.now();
  const secret = randomBytes(32).toString('base64url');
  const session = await Session.create({
    kind,
    user: account._id,
    tokenHash: hashSecret(kind, secret),
    tokenVersion: account.tokenVersion,
    expiresAt: expiresAt ?? new Date(now + POLICIES[kind].maxAgeMs),
    lastSeenAt: new Date(now),
    ...describeRequest(req, kind),
  });

  setSessionCookie(res, kind, `${session.id}.${secret}`, session.expiresAt.getTime() - now);
  req.authSession = session;
  await trimSessions(kind, account._id);
  return session;
}

/**
 * The account behind the request's session cookie → { account, session }.
 * Without a valid session → { account: null, expired } (`expired`: a session cookie was sent but no longer works).
 * Also keeps the session alive: renews sliding sessions and «last active».
 */
export async function resolveSession(req, res, kind) {
  const raw = req.cookies?.[POLICIES[kind].cookie];
  if (raw === undefined) return upgradeLegacySession(req, res, kind);

  const found = await loadSession(kind, raw);
  if (!found) {
    clearSessionCookie(res, kind);
    return { account: null, expired: true };
  }

  await keepAlive(req, res, kind, found.session, raw);
  if (req.cookies?.[LEGACY_COOKIES[kind]] !== undefined) clearLegacyCookie(res, kind);
  req.authSession = found.session;
  return found;
}

/**
 * Logs this browser out: deletes its session on the server and removes the cookie.
 * → the session that ended (null if there was none), for what must follow it (the customer goes offline).
 */
export async function endSession(req, res, kind, { keepCookie = false } = {}) {
  const raw = req.cookies?.[POLICIES[kind].cookie];
  const token = parseToken(raw);
  const ended = token
    ? await Session.findOneAndDelete({ _id: token.id, kind, tokenHash: hashSecret(kind, token.secret) }).select('user onlineUntil visit').lean()
    : null;
  if (!keepCookie && raw !== undefined) clearSessionCookie(res, kind);
  if (req.cookies?.[LEGACY_COOKIES[kind]] !== undefined) clearLegacyCookie(res, kind);
  return ended;
}

/** Ends every session of an account — except `except` (the device that asked) when given. */
export function revokeSessions(kind, userId, { except } = {}) {
  return Session.deleteMany({ kind, user: userId, ...(except && { _id: { $ne: except } }) });
}

/** The account's signed-in devices, most recently used first. */
export function listSessions(kind, account) {
  return Session.find({ kind, user: account._id, tokenVersion: account.tokenVersion, expiresAt: { $gt: new Date() } })
    .sort({ lastSeenAt: -1 })
    .limit(SESSION_LIMITS.maxPerAccount)
    .lean();
}

/* ───────────── internals ───────────── */

async function loadSession(kind, raw) {
  const token = parseToken(raw);
  if (!token) return null;

  const session = await Session.findOne({ _id: token.id, kind }).select('+tokenHash');
  // Wrong secret: a forged or outdated cookie — the real session (if any) is left alone.
  if (!session || !sameHash(session.tokenHash, hashSecret(kind, token.secret))) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await session.deleteOne(); // MongoDB's TTL cleanup runs about once a minute — never accept a late one
    return null;
  }

  const account = await POLICIES[kind].model.findById(session.user);
  if (!account?.isActive || account.tokenVersion !== session.tokenVersion) {
    await session.deleteOne();
    return null;
  }
  return { account, session };
}

async function keepAlive(req, res, kind, session, raw) {
  const { maxAgeMs, sliding } = POLICIES[kind];
  const now = Date.now();
  const update = {};

  if (sliding && session.expiresAt.getTime() - now < maxAgeMs - SESSION_LIMITS.renewEveryMs) {
    update.expiresAt = new Date(now + maxAgeMs);
  }
  if (update.expiresAt || now - session.lastSeenAt.getTime() >= SESSION_LIMITS.touchEveryMs) {
    Object.assign(update, { lastSeenAt: new Date(now), ...(req.ip && { ip: req.ip }), ...requestLocation(req, kind) });
  }
  if (Object.keys(update).length === 0) return;

  const forget = kind === 'customer' && (session.city || session.region);
  await Session.updateOne({ _id: session._id }, { $set: update, ...(forget && { $unset: FORGET_PRECISE_PLACE }) });
  Object.assign(session, update);
  if (update.expiresAt) setSessionCookie(res, kind, raw, maxAgeMs);
}

/** Keeps the newest SESSION_LIMITS.maxPerAccount sessions of the account. */
async function trimSessions(kind, userId) {
  const extra = await Session.find({ kind, user: userId })
    .sort({ lastSeenAt: -1 })
    .skip(SESSION_LIMITS.maxPerAccount)
    .select('_id')
    .lean();
  if (extra.length) await Session.deleteMany({ _id: { $in: extra.map(({ _id }) => _id) } });
}

/* ───────────── browsers signed in before sessions existed ─────────────
 * Until 2026-12-04 a signed JWT was kept in "sid" / "admin_sid" (path /api). A browser still holding a
 * valid one is moved to a real session on its next request — nobody gets logged out by the upgrade.
 * Every such token has expired by 2027-01-04; this block can be deleted after that.
 */
const LEGACY_COOKIES = Object.freeze({ customer: 'sid', admin: 'admin_sid' });
const LEGACY_ISSUER = '3allmodashein-api';

const clearLegacyCookie = (res, kind) => {
  const { priority: _priority, ...options } = cookieOptions();
  res.clearCookie(LEGACY_COOKIES[kind], { ...options, path: '/api' });
};

async function upgradeLegacySession(req, res, kind) {
  const token = req.cookies?.[LEGACY_COOKIES[kind]];
  if (token === undefined) return { account: null, expired: false };

  let payload;
  try {
    payload = jwt.verify(token, POLICIES[kind].secret, { algorithms: ['HS256'], audience: kind, issuer: LEGACY_ISSUER });
  } catch {
    payload = null; // expired, forged or from another app
  }
  const account = mongoose.isValidObjectId(payload?.sub) ? await POLICIES[kind].model.findById(payload.sub) : null;
  if (!account?.isActive || account.tokenVersion !== payload.tv) {
    clearLegacyCookie(res, kind);
    return { account: null, expired: true };
  }

  // Customers move to the long sliding session; team members keep the end time of their original login.
  const session = await startSession(req, res, kind, account, POLICIES[kind].sliding ? {} : { expiresAt: new Date(payload.exp * 1000) });
  return { account, session };
}
