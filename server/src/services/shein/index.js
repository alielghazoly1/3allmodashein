import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { waitUntil } from '@vercel/functions';
import { SHEIN_STORE, sheinStoreName } from '@3allmoda/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ApiError } from '../../core/ApiError.js';
import { SheinCache } from '../../models/SheinCache.js';
import { providerKey, removeProviderKey, saveProviderKey } from './apiKey.js';
import { getSettings } from '../settings.js';
import { inspectSheinLink } from './shareLinks.js';
import { fetchBag, fetchProduct } from './omkar.js';
import * as fast from './crawlora.js';

/**
 * «تسعير شي إن»: a SHEIN link → the product (with its sizes) or the shared bag, from the Saudi store, in riyals.
 *
 * Two providers read SHEIN live: crawlora.net (./crawlora.js — products only, in seconds; used whenever its key is
 * set) and omkar.cloud (./omkar.js — products in about a minute, shared bags in up to three). So each reading is a
 * job, run in the background (models/SheinCache):
 *   startLookup(link, { fresh, productOnly })  — what was pasted (already cleaned by sheinLookupSchema);
 *                                                productOnly: the customers' tool — a bag link is refused for free
 *   startProduct(goodsId, { fresh })           — one product by id (another colour, the sizes of a bag item)
 *   readJob(id)                                — where a reading is; the page asks every few seconds
 * → { id, kind, state: 'pending' | 'ready' | 'failed', startedAt, preview?, result?, error? }
 *   preview: { name, image } of a product shared from the app — shown at once, before SHEIN answers.
 * Whoever pastes a link being read joins that reading, and the answer is kept a few minutes: SHEIN is read once.
 * `fresh` reads it again (one call of the monthly plan). A quick answer comes back at once, without waiting for the
 * page to ask. Prices stay in riyals here — the pages turn them into pounds at the current rate.
 *
 * Runs in the background of a long-lived server (npm run dev, a VPS). On Vercel a function stops at its maxDuration
 * (vercel.json): the reading is kept alive with waitUntil, within the function's maxDuration.
 * The feature lives in this folder, models/SheinCache.js and modules/admin/shein — remove those to remove it.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/**
 * Reading SHEIN takes seconds to a minute, opening a saved reading is instant: a product is kept 12 hours (whoever pastes it again
 * that day gets it at once, for free — the team checks the price when it confirms the order), a bag 10 minutes.
 */
const KEEP_MS = { product: 12 * 60 * MINUTE, bag: 10 * MINUTE };
/** A reading still pending after this is over (the provider gives up before: omkar.js). */
const JOB_MAX_MS = 4 * MINUTE;
/** A failed reading is kept just long enough for the page waiting on it to see why. */
const FAILED_KEEP_MS = 2 * MINUTE;
/** How long the request that starts a reading waits before answering "pending": short, so the product's photo and name (the preview) show within ~2 s; SHEIN answers in ~1 s at best. */
const QUICK_WAIT_MS = env.isTest ? 300 : 1_200;
const QUOTA_ID = 'quota';

const hash = (value) => createHash('sha256').update(String(value)).digest('base64url').slice(0, 32);
const productId = (goodsId) => `product:${SHEIN_STORE.country}:${goodsId}`;

/** What a reading id looks like (the page polls /jobs/:id). */
export const JOB_ID = /^(?:product:[A-Z]{2}:\d{4,20}|(?:bag|link):[\w-]{32})$/;

function readingId(target) {
  if (target.kind === 'product') return productId(target.goodsId);
  if (target.kind === 'bag' && target.shareId) return `bag:${hash(target.shareId)}`;
  return `link:${hash(target.link)}`;
}

const wrongStore = (target) =>
  new ApiError(
    422,
    `${target.kind === 'bag' ? 'السلة دي' : 'اللينك ده'} من شي إن ${sheinStoreName(target.country)} — لازم يكون من ${SHEIN_STORE.label} ` +
      'عشان الأسعار تبقى بالريال. غيّر البلد في تطبيق شي إن للسعودية وابعت اللينك تاني',
    undefined,
    'SHEIN_WRONG_STORE',
  );

const bagRefused = () =>
  new ApiError(422, 'ده لينك سلة — هنا بنقرا منتج واحد: افتح المنتج نفسه في شي إن وابعت لينكه', undefined, 'SHEIN_BAG_LINK');

const TIMED_OUT = { status: 504, code: 'SHEIN_TIMEOUT', message: 'القراية من شي إن وقفت في النص — جرب تاني' };

/** What the page sees of a reading. `cached`: the answer was already there (nothing was read for this request). */
function jobOf(doc, { cached = false } = {}) {
  const stale = doc.status === 'pending' && doc.startedAt < new Date(Date.now() - JOB_MAX_MS);
  const state = stale ? 'failed' : doc.status;
  return {
    id: doc._id,
    kind: doc.data?.kind ?? doc.kind ?? 'unknown',
    state,
    startedAt: doc.startedAt ?? null,
    ...(state !== 'ready' && (doc.preview?.name || doc.preview?.image) && { preview: { name: doc.preview.name ?? null, image: doc.preview.image ?? null } }),
    ...(state === 'ready' && { result: { ...doc.data, fetchedAt: doc.fetchedAt, cached } }),
    ...(state === 'failed' && { error: stale ? TIMED_OUT : doc.error }),
  };
}

/* ───────────── the plan's counters ───────────── */

/** The plan's calls left, as the provider last said (kept for the page, whichever server instance asked). */
async function saveQuota(quota) {
  if (!quota) return;
  const now = new Date();
  await SheinCache.updateOne(
    { _id: QUOTA_ID },
    { $set: { status: 'ready', data: quota, fetchedAt: now, expiresAt: new Date(now.getTime() + 40 * DAY) } },
    { upsert: true },
  ).catch((err) => logger.warn({ err: err.message }, 'SHEIN quota not saved'));
}

/** Calls the provider and keeps the plan's counters, also when it refuses. */
async function withQuota(request) {
  try {
    const answer = await request();
    await saveQuota(answer.quota);
    return answer;
  } catch (err) {
    await saveQuota(err.quota);
    throw err;
  }
}

/**
 * One product: by the fast provider when its key is set and the product's id is known, otherwise by omkar.
 * `name`: the product's Arabic name from the shared link (the fast provider names it in English only).
 */
async function loadProduct(product, { name } = {}) {
  if (/^\d+$/.test(String(product)) && (await providerKey('crawlora')).key) {
    const read = (await fast.fetchProduct(String(product))).product;
    return { kind: 'product', product: name ? { ...read, name } : read };
  }
  return { kind: 'product', product: (await withQuota(() => fetchProduct(product))).product };
}
const loadBag = async (link) => ({ kind: 'bag', bag: (await withQuota(() => fetchBag(link))).bag });

/** A link we couldn't read beforehand: the provider decides — a product, otherwise a bag. */
async function loadUnknown(link) {
  try {
    return await loadProduct(link);
  } catch (err) {
    if (err?.code !== 'SHEIN_NOT_FOUND') throw err;
    return loadBag(link).catch(() => {
      throw err;
    });
  }
}

/* ───────────── readings ───────────── */

const publicError = (err) =>
  err instanceof ApiError
    ? { status: err.status, code: err.code, message: err.message }
    : { status: 502, code: 'SHEIN_UNAVAILABLE', message: 'حصلت مشكلة وإحنا بنقرا من شي إن — جرب تاني' };

/** Runs a reading to its end and writes the answer (or why it failed). Never rejects. */
async function run(id, startedAt, load) {
  try {
    const data = await load();
    const fetchedAt = new Date();
    const ready = { status: 'ready', kind: data.kind, data, fetchedAt, expiresAt: new Date(fetchedAt.getTime() + KEEP_MS[data.kind]) };
    await SheinCache.updateOne({ _id: id, startedAt }, { $set: ready, $unset: { error: 1 } });
    // a link we couldn't read beforehand: the product is now known by its id too
    const alias = data.kind === 'product' ? productId(data.product.goodsId) : null;
    if (alias && alias !== id) await SheinCache.updateOne({ _id: alias }, { $set: { ...ready, startedAt } }, { upsert: true });
  } catch (err) {
    if (!(err instanceof ApiError)) logger.error({ err }, 'SHEIN reading failed');
    await SheinCache.updateOne(
      { _id: id, startedAt },
      { $set: { status: 'failed', error: publicError(err), expiresAt: new Date(Date.now() + FAILED_KEEP_MS) }, $unset: { data: 1 } },
    ).catch((saveErr) => logger.warn({ err: saveErr.message }, 'SHEIN failure not saved'));
  }
}

/** Takes the reading of `id` (null when another request took it a moment before). */
async function claim(id, kind, seen, now, preview) {
  const pending = { kind, status: 'pending', startedAt: now, expiresAt: new Date(now.getTime() + JOB_MAX_MS), ...(preview && { preview }) };
  try {
    if (!seen) return (await SheinCache.create({ _id: id, ...pending })).toObject();
    return await SheinCache.findOneAndUpdate(
      { _id: id, status: seen.status, startedAt: seen.startedAt ?? null },
      { $set: pending, $unset: { data: 1, error: 1, fetchedAt: 1, ...(!preview && { preview: 1 }) } },
      { returnDocument: 'after' },
    ).lean();
  } catch (err) {
    if (err?.code === 11000) return null;
    throw err;
  }
}

/** The kept answer, the reading already running, or a new reading. `preview`: the product's share page preview. */
async function start(id, kind, load, { fresh = false, preview = null } = {}) {
  const now = new Date();
  const seen = await SheinCache.findById(id).lean();
  if (seen?.status === 'ready' && seen.expiresAt > now && !fresh) return jobOf(seen, { cached: true });
  if (seen?.status === 'pending' && seen.startedAt > new Date(now.getTime() - JOB_MAX_MS)) return jobOf({ preview, ...seen });

  const claimed = await claim(id, kind, seen, now, preview);
  if (!claimed) {
    const other = await SheinCache.findById(id).lean();
    if (other) return jobOf(other);
    throw ApiError.conflict('حصل تعارض وإحنا بنبدأ القراية — جرب تاني', undefined, 'SHEIN_RETRY');
  }

  const running = run(id, claimed.startedAt, load);
  // on Vercel the function would be frozen once the answer is sent: keep it alive until the reading is saved
  // (vercel.json maxDuration; elsewhere this does nothing)
  waitUntil(running.catch(() => {}));
  const finished = await Promise.race([running.then(() => true), delay(QUICK_WAIT_MS, false, { ref: false })]);
  if (!finished) return jobOf(claimed);
  return jobOf((await SheinCache.findById(id).lean()) ?? claimed);
}

export async function startLookup(link, { fresh = false, productOnly = false } = {}) {
  const target = await inspectSheinLink(link);
  if (target.country && target.country !== SHEIN_STORE.country) throw wrongStore(target);
  if (productOnly && target.kind === 'bag') throw bagRefused();

  const load = () => {
    if (target.kind === 'bag') return loadBag(link);
    if (target.kind === 'product') return loadProduct(target.goodsId, { name: target.preview?.name });
    return productOnly ? loadProduct(link) : loadUnknown(link);
  };
  return start(readingId(target), target.kind, load, { fresh, preview: target.preview ?? null });
}

export function startProduct(goodsId, { fresh = false } = {}) {
  return start(productId(goodsId), 'product', () => loadProduct(goodsId), { fresh });
}

export async function readJob(id) {
  const doc = id === QUOTA_ID ? null : await SheinCache.findById(id).lean();
  if (!doc) throw new ApiError(404, 'القراية دي مبقتش موجودة — الصق اللينك تاني', undefined, 'SHEIN_JOB_GONE');
  return jobOf(doc);
}

const keyInfo = (key) => ({ source: key.source, hint: key.hint, updatedAt: key.updatedAt, unreadable: key.unreadable });

export async function sheinStatus({ withKey = false } = {}) {
  const [settings, quota, omkar, crawlora] = await Promise.all([getSettings(), sheinQuota(), providerKey('omkar'), providerKey('crawlora')]);
  return {
    connected: Boolean(omkar.key || crawlora.key),
    /** products are read in seconds (crawlora) */
    fast: Boolean(crawlora.key),
    /** shared bags can be read (omkar only) */
    bags: Boolean(omkar.key),
    rate: settings.sarRate,
    quota,
    store: SHEIN_STORE,
    // for the owner: where each key comes from and its last characters — never a key itself
    ...(withKey && { keys: { omkar: keyInfo(omkar), crawlora: keyInfo(crawlora) } }),
  };
}

/**
 * The owner sets a provider's key from the dashboard, or removes it (omkar: back to the server's SHEIN_API_KEY).
 * The readings that failed belong to the old key, and omkar's plan counter to its old key: forgotten.
 */
export async function setProviderKey(provider, apiKey, adminId) {
  await (apiKey ? saveProviderKey(provider, apiKey, adminId) : removeProviderKey(provider));
  await SheinCache.deleteMany({ $or: [...(provider === 'omkar' ? [{ _id: QUOTA_ID }] : []), { status: 'failed' }] });
}

/** The plan's calls left (null until the provider has answered once). */
export async function sheinQuota() {
  return (await SheinCache.findById(QUOTA_ID).lean())?.data ?? null;
}
