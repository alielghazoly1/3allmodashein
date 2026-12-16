import { DEFAULT_AUTO_REPLY } from '@3allmoda/shared';
import { env } from '../config/env.js';
import { Settings } from '../models/Settings.js';

/**
 * Settings saved from the dashboard win; server/.env values are the fallback.
 * Cached in memory (they are read on every page load), refreshed on every save — and read again after CACHE_MS, so
 * the other server instances (Vercel runs several) see a change within seconds too.
 */
const CACHE_MS = 30_000;
let cache = null;
let cachedAt = 0;

const resolve = (doc) => ({
  supportWhatsapp: doc?.supportWhatsapp || env.SUPPORT_WHATSAPP || null,
  supportInstagram: doc?.supportInstagram || env.SUPPORT_INSTAGRAM,
  autoReplyEnabled: doc?.autoReplyEnabled ?? true,
  autoReplyMessage: doc?.autoReplyMessage || DEFAULT_AUTO_REPLY,
  sarRate: doc?.sarRate ?? null,
  depositPlans: (doc?.depositPlans ?? []).map(({ percent, rate }) => ({ percent, rate })),
  depositPlansUpdatedBy: doc?.depositPlansUpdatedBy?.name ?? null,
  depositPlansUpdatedAt: doc?.depositPlansUpdatedAt ?? null,
  updatedAt: doc?.updatedAt ?? null,
  updatedBy: doc?.updatedBy?.name ?? null,
});

const POPULATE = [
  { path: 'updatedBy', select: 'name' },
  { path: 'depositPlansUpdatedBy', select: 'name' },
];

export async function getSettings() {
  if (!cache || Date.now() - cachedAt > CACHE_MS) {
    const doc = await Settings.findOne({ key: 'site' }).populate(POPULATE).lean();
    cache = resolve(doc);
    cachedAt = Date.now();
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
    .populate(POPULATE)
    .lean();
  cache = resolve(doc);
  cachedAt = Date.now();
  return cache;
}

/**
 * «خطط الديبوزيت» — saved apart from the other settings (their own who / when: «مسؤول التسعير» edits them, not only
 * the owner). → the settings, as getSettings gives them.
 */
export async function setDepositPlans(plans, adminId) {
  const doc = await Settings.findOneAndUpdate(
    { key: 'site' },
    { $set: { depositPlans: plans, depositPlansUpdatedBy: adminId, depositPlansUpdatedAt: new Date() } },
    { upsert: true, returnDocument: 'after', runValidators: true },
  )
    .populate(POPULATE)
    .lean();
  cache = resolve(doc);
  cachedAt = Date.now();
  return cache;
}

/** For tests. */
export function clearSettingsCache() {
  cache = null;
  cachedAt = 0;
}
