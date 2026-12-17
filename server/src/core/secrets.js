import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Secrets kept in the database (the SHEIN provider key, the gift cards GSH are paid with, the authenticators): AES-256-GCM, each use with
 * a key of its own derived from JWT_ADMIN_SECRET (HKDF) — the database alone never reads them, and one use's key never
 * opens another's. Changing JWT_ADMIN_SECRET makes what was saved before unreadable (open() throws).
 *   const sealed = seal('12345678', SECRET.giftCard)   → { iv, tag, data } (base64)
 *   open(sealed, SECRET.giftCard)                       → '12345678'
 *   lookup('12345678', SECRET.giftCardLookup)          → the same hex for the same card: found without being read
 */
export const SECRET = Object.freeze({
  providerKey: { salt: 'shein-provider-key', info: '3allmoda provider keys v1' },
  giftCard: { salt: 'gsh-gift-card', info: '3allmoda gift cards v1' },
  authenticator: { salt: 'admin-authenticator', info: '3allmoda authenticator v1' },
  giftCardLookup: { salt: 'gsh-gift-card-lookup', info: '3allmoda gift card lookup v1' },
});

const keys = new Map(); // purpose → { secret, key }

function keyOf(purpose) {
  const known = keys.get(purpose);
  if (known?.secret === env.JWT_ADMIN_SECRET) return known.key;
  const key = Buffer.from(hkdfSync('sha256', env.JWT_ADMIN_SECRET, purpose.salt, purpose.info, 32));
  keys.set(purpose, { secret: env.JWT_ADMIN_SECRET, key });
  return key;
}

export function seal(text, purpose) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyOf(purpose), iv);
  const data = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}

/** The text back — throws when it was sealed with another secret or changed since (GCM checks it). */
export function open({ iv, tag, data }, purpose) {
  const decipher = createDecipheriv('aes-256-gcm', keyOf(purpose), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}

/** null instead of throwing (a secret saved before JWT_ADMIN_SECRET changed). */
export function tryOpen(sealed, purpose) {
  if (!sealed?.iv || !sealed?.tag || !sealed?.data) return null;
  try {
    return open(sealed, purpose);
  } catch {
    return null;
  }
}

/** A keyed fingerprint (HMAC-SHA256): equal for equal texts, and nothing about the text without the key. */
export const lookup = (text, purpose) => createHmac('sha256', keyOf(purpose)).update(String(text)).digest('hex');
