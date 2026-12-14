import { DEFAULT_AUTO_REPLY } from '@3allmoda/shared';
import { env } from '../config/env.js';
import { Settings } from '../models/Settings.js';

/**
 * Settings saved from the dashboard win; server/.env values are the fallback.
 * Cached in memory (they are read on every page load) and refreshed on every save.
 */
let cache = null;

const resolve = (doc) => ({
  supportWhatsapp: doc?.supportWhatsapp || env.SUPPORT_WHATSAPP || null,
  supportInstagram: doc?.supportInstagram || env.SUPPORT_INSTAGRAM,
  autoReplyEnabled: doc?.autoReplyEnabled ?? true,
  autoReplyMessage: doc?.autoReplyMessage || DEFAULT_AUTO_REPLY,
  sarRate: doc?.sarRate ?? null,
  updatedAt: doc?.updatedAt ?? null,
  updatedBy: doc?.updatedBy?.name ?? null,
});

export async function getSettings() {
  if (!cache) {
    const doc = await Settings.findOne({ key: 'site' }).populate('updatedBy', 'name').lean();
    cache = resolve(doc);
  }
  return cache;
}

/** '' clears a value (falls back to the .env default). */
export async function updateSettings(changes, adminId) {
  const set = { updatedBy: adminId };
  const unset = {};
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) continue;
    if (value === '') unset[key] = 1;
    else set[key] = value;
  }
  const doc = await Settings.findOneAndUpdate(
    { key: 'site' },
    { $set: set, ...(Object.keys(unset).length && { $unset: unset }) },
    { upsert: true, returnDocument: 'after', runValidators: true },
  )
    .populate('updatedBy', 'name')
    .lean();
  cache = resolve(doc);
  return cache;
}

/** For tests. */
export function clearSettingsCache() {
  cache = null;
}
