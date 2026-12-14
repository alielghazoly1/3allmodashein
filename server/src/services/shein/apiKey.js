import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ProviderKey } from '../../models/ProviderKey.js';

/**
 * The keys of the SHEIN data providers, set by the owner from the dashboard:
 *   omkar    — omkar.cloud: products and shared bags (~50 s the first time). Or SHEIN_API_KEY in the server's settings;
 *              the dashboard's wins.
 *   crawlora — crawlora.net: products only, in seconds. Used for products whenever it is set.
 * Saved encrypted (AES-256-GCM, with a key derived from JWT_ADMIN_SECRET — changing that secret makes a saved key
 * unreadable: the page then asks for it again). No answer ever carries a key, only its last 4 characters.
 *   providerKey('omkar') → { key, source: 'dashboard' | 'server' | null, hint, updatedAt, unreadable }
 */
export const PROVIDERS = Object.freeze(['omkar', 'crawlora']);
/** The documents' ids ('shein' is omkar's, from before there were two). */
const IDS = { omkar: 'shein', crawlora: 'crawlora' };
const SERVER_KEYS = { omkar: () => env.SHEIN_API_KEY, crawlora: () => null };
/** Each server instance remembers a key a little while (another instance sees a change within this time). */
const REMEMBER_MS = env.isTest ? 0 : 30_000;

const remembered = new Map(); // provider → { at, value }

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

/** A provider's key, and where it comes from. */
export async function providerKey(provider) {
  const seen = remembered.get(provider);
  if (seen && Date.now() - seen.at < REMEMBER_MS) return seen.value;

  const saved = await ProviderKey.findById(IDS[provider]).lean();
  let value = null;
  let unreadable = false;
  if (saved) {
    try {
      value = { key: decrypt(saved), source: 'dashboard', hint: saved.hint, updatedAt: saved.updatedAt };
    } catch {
      unreadable = true; // JWT_ADMIN_SECRET changed since it was saved
      logger.warn({ provider }, 'A SHEIN provider key saved from the dashboard cannot be read any more — it must be set again');
    }
  }
  const serverKey = SERVER_KEYS[provider]();
  if (!value && serverKey) value = { key: serverKey, source: 'server', hint: keyHint(serverKey), updatedAt: null };
  value = { ...(value ?? { key: null, source: null, hint: null, updatedAt: null }), unreadable };

  remembered.set(provider, { at: Date.now(), value });
  return value;
}

/** The owner's key for a provider, from the dashboard (replaces the one saved before). */
export async function saveProviderKey(provider, key, adminId) {
  await ProviderKey.findByIdAndUpdate(
    IDS[provider],
    { $set: { ...encrypt(key), hint: keyHint(key), updatedBy: adminId } },
    { upsert: true, runValidators: true },
  );
  remembered.delete(provider);
}

/** Forget the dashboard's key (omkar: back to the server's SHEIN_API_KEY, if it has one). */
export async function removeProviderKey(provider) {
  await ProviderKey.deleteOne({ _id: IDS[provider] });
  remembered.delete(provider);
}
