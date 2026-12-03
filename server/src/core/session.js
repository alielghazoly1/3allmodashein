import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/**
 * Sessions = a signed JWT inside an httpOnly cookie (JavaScript in the browser can
 * never read it, so XSS cannot steal it). Customers and admins use different
 * cookies, secrets and audiences — a customer token can never open the dashboard.
 * `tv` (token version) lets us revoke every session of a user instantly.
 */
const ISSUER = '3allmodashein-api';

export const SESSION = Object.freeze({
  customer: {
    cookie: 'sid',
    secret: env.JWT_CUSTOMER_SECRET,
    audience: 'customer',
    maxAgeMs: env.CUSTOMER_SESSION_DAYS * 24 * 60 * 60 * 1000,
  },
  admin: {
    cookie: 'admin_sid',
    secret: env.JWT_ADMIN_SECRET,
    audience: 'admin',
    maxAgeMs: env.ADMIN_SESSION_HOURS * 60 * 60 * 1000,
  },
});

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE ?? env.isProd,
  sameSite: env.COOKIE_SAMESITE,
  path: '/api',
  ...(env.COOKIE_DOMAIN && { domain: env.COOKIE_DOMAIN }),
});

export function issueSession(res, kind, user) {
  const { cookie, secret, audience, maxAgeMs } = SESSION[kind];
  const token = jwt.sign({ tv: user.tokenVersion }, secret, {
    algorithm: 'HS256',
    subject: String(user._id),
    audience,
    issuer: ISSUER,
    expiresIn: Math.floor(maxAgeMs / 1000),
  });
  res.cookie(cookie, token, { ...cookieOptions(), maxAge: maxAgeMs });
}

export function clearSession(res, kind) {
  res.clearCookie(SESSION[kind].cookie, cookieOptions());
}

/** Returns the token payload, or null if the token is invalid/expired/forged. */
export function readSessionToken(kind, token) {
  const { secret, audience } = SESSION[kind];
  try {
    return jwt.verify(token, secret, { algorithms: ['HS256'], audience, issuer: ISSUER });
  } catch {
    return null;
  }
}
