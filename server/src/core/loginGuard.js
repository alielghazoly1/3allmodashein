import { ipKeyGenerator } from 'express-rate-limit';
import { counters } from '../services/rateLimitStore.js';
import { ApiError } from './ApiError.js';

/**
 * Password-guessing protection, on top of the account lock (models/plugins/loginProtection.js).
 *
 * Wrong passwords are counted per account *and network*: someone guessing a customer's password is
 * stopped after a few tries, while the real customer — on their own network — can still sign in.
 * (A lock on the account alone would let anyone who knows a phone number keep its owner locked out.)
 * A generous per-network ceiling stops one network from trying many accounts; it stays high because
 * Egyptian mobile operators put many customers behind the same IP address.
 *
 * Counters live in MongoDB, so they hold across every server instance (see services/rateLimitStore.js).
 */
export const LOGIN_LIMITS = Object.freeze({
  perAccountAndNetwork: 5,
  perNetwork: 50,
  windowMinutes: 15,
});

const WINDOW_MS = LOGIN_LIMITS.windowMinutes * 60 * 1000;

function keysFor(kind, identifier, req) {
  const network = ipKeyGenerator(req.ip ?? 'unknown'); // IPv6: the whole /56 is one network
  return { account: `login:${kind}:${identifier}|${network}`, network: `login-net:${network}` };
}

/** Throws 429 when this account/network has to wait. Checked before the password is even looked at. */
export async function assertLoginAllowed(kind, identifier, req) {
  const keys = keysFor(kind, identifier, req);
  const [account, network] = await Promise.all([counters.get(keys.account), counters.get(keys.network)]);

  if ((account?.totalHits ?? 0) >= LOGIN_LIMITS.perAccountAndNetwork) {
    throw ApiError.tooMany(
      `محاولات غلط كتير على الحساب ده — استنى ${LOGIN_LIMITS.windowMinutes} دقيقة وجرب تاني، أو كلّم خدمة العملاء يعملولك كلمة مرور جديدة`,
      'TOO_MANY_ATTEMPTS',
    );
  }
  if ((network?.totalHits ?? 0) >= LOGIN_LIMITS.perNetwork) {
    throw ApiError.tooMany(`محاولات دخول كتير من نفس الشبكة — استنى ${LOGIN_LIMITS.windowMinutes} دقيقة وجرب تاني`, 'RATE_LIMITED');
  }
}

export async function recordLoginFailure(kind, identifier, req) {
  const keys = keysFor(kind, identifier, req);
  await Promise.all([counters.hit(keys.account, WINDOW_MS), counters.hit(keys.network, WINDOW_MS)]);
}

/** A successful login wipes that account/network's wrong attempts (the network ceiling keeps counting). */
export async function clearLoginFailures(kind, identifier, req) {
  await counters.reset(keysFor(kind, identifier, req).account);
}
