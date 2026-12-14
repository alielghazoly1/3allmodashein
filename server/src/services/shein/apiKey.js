import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ProviderKey } from '../../models/ProviderKey.js';

/**
 * The key of the SHEIN data provider (omkar.cloud): set by the owner from the dashboard while it is tried, or
 * SHEIN_API_KEY in the server's settings. The dashboard's wins. Saved encrypted (AES-256-GCM, with a key derived from
 * JWT_ADMIN_SECRET — changing that secret makes the saved key unreadable: the page then asks for it again).
 *   sheinKey() → { key, source: 'dashboard' | 'server' | null, hint, updatedAt, unreadable }
 */
const ID = 'shein';
/** Each server instance remembers the key a little while (another instance sees a change within this time). */
const REMEMBER_MS = env.isTest ? 0 : 30_000;

let remembered = null; // { at, value }

const cipherKey = () => Buffer.from(hkdfSync('sha256', env.JWT_ADMIN_SECRET, 'shein-provider-key', '3allmoda provider keys v1', 32));
export const keyHint = (key) => `••••${key.slice(-4)}`;

function encrypt(key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', cipherKey(), iv);
  const data = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}

function decrypt({ iv, tag, data }) {
  const decipher = createDecipheriv('aes-256-gcm', cipherKey(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}

/** The key to call the provider with, and where it comes from. */
export async function sheinKey() {
  if (remembered && Date.now() - remembered.at < REMEMBER_MS) return remembered.value;

  const saved = await ProviderKey.findById(ID).lean();
  let value = null;
  let unreadable = false;
  if (saved) {
    try {
      value = { key: decrypt(saved), source: 'dashboard', hint: saved.hint, updatedAt: saved.updatedAt };
    } catch {
      unreadable = true; // JWT_ADMIN_SECRET changed since it was saved
      logger.warn('The SHEIN key saved from the dashboard cannot be read any more — it must be set again');
    }
  }
  if (!value && env.SHEIN_API_KEY) value = { key: env.SHEIN_API_KEY, source: 'server', hint: keyHint(env.SHEIN_API_KEY), updatedAt: null };
  value = { ...(value ?? { key: null, source: null, hint: null, updatedAt: null }), unreadable };

  remembered = { at: Date.now(), value };
  return value;
}

/** The owner's key, from the dashboard (replaces the one saved before). */
export async function saveSheinKey(key, adminId) {
  await ProviderKey.findByIdAndUpdate(
    ID,
    { $set: { ...encrypt(key), hint: keyHint(key), updatedBy: adminId } },
    { upsert: true, runValidators: true },
  );
  remembered = null;
}

/** Back to the server's key (SHEIN_API_KEY), if it has one. */
export async function removeSheinKey() {
  await ProviderKey.deleteOne({ _id: ID });
  remembered = null;
}
