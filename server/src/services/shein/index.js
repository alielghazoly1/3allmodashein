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
import { fetchProduct } from './crawlora.js';

/**
 * «تسعير شي إن»: a SHEIN product link → the product with its colours and sizes, from the Saudi store, in riyals.
 *
 * SHEIN is read by crawlora.net (./crawlora.js), in seconds. Each reading is a job, run in the background
 * (models/SheinCache), so a slow answer never holds a request:
 *   startLookup(link, { fresh })    — what was pasted (already cleaned by sheinLookupSchema); a bag link is refused
 *   startProduct(goodsId, { fresh }) — one product by id (another colour)
 *   readJob(id)                     — where a reading is; the page asks every second or two
 * → { id, kind: 'product', state: 'pending' | 'ready' | 'failed', startedAt, preview?, result?, error? }
 *   preview: { name, image } of a product shared from the app — shown at once, before SHEIN answers.
 * Whoever pastes a product being read joins that reading, and the answer is kept 12 hours: SHEIN is read once.
 * `fresh` reads it again (one call of the plan). A quick answer comes back at once, without waiting for the page to
 * ask. Prices stay in riyals here — the pages turn them into pounds at the current rate.
 *
 * On Vercel a function stops at its maxDuration (vercel.json): the reading is kept alive with waitUntil.
 * The feature lives in this folder, models/SheinCache.js and modules/admin/shein — remove those to remove it.
 */

const MINUTE = 60_000;
/**
 * Opening a saved reading is instant and free: a product is kept 12 hours (whoever pastes it again that day gets it at
 * once — the team checks the price when it confirms the order).
 */
const KEEP_MS = 12 * 60 * MINUTE;
/** A reading still pending after this is over (the provider gives up before: crawlora.js). */
const JOB_MAX_MS = 4 * MINUTE;
/** A failed reading is kept just long enough for the page waiting on it to see why. */
const FAILED_KEEP_MS = 2 * MINUTE;
/**
 * How long the request that starts a reading waits before answering "pending": short, so the product's photo and name
 * (the preview) show within ~2 s.
 */
const QUICK_WAIT_MS = env.isTest ? 300 : 1_200;

const productId = (goodsId) => `product:${SHEIN_STORE.country}:${goodsId}`;

/** What a reading id looks like (the page polls /jobs/:id). */
export const JOB_ID = /^product:[A-Z]{2}:\d{4,20}$/;

const wrongStore = (target) =>
  new ApiError(
    422,
    `اللينك ده من شي إن ${sheinStoreName(target.country)} — لازم يكون من ${SHEIN_STORE.label} ` +
      'عشان الأسعار تبقى بالريال. غيّر البلد في تطبيق شي إن للسعودية وابعت اللينك تاني',
    undefined,
    'SHEIN_WRONG_STORE',
  );

const bagRefused = () =>
  new ApiError(422, 'ده لينك سلة — هنا بنقرا منتج واحد: افتح المنتج نفسه في شي إن وابعت لينكه', undefined, 'SHEIN_BAG_LINK');

/** A link we couldn't find the product's id in (SHEIN is read by that id). */
const noProduct = () =>
  new ApiError(422, 'مش لاقيين المنتج في اللينك ده — افتح المنتج في شي إن السعودية وابعت لينكه (زرار المشاركة)', undefined, 'SHEIN_NOT_FOUND');

const TIMED_OUT = { status: 504, code: 'SHEIN_TIMEOUT', message: 'القراية من شي إن وقفت في النص — جرب تاني' };

/** What the page sees of a reading. `cached`: the answer was already there (nothing was read for this request). */
function jobOf(doc, { cached = false } = {}) {
  const stale = doc.status === 'pending' && doc.startedAt < new Date(Date.now() - JOB_MAX_MS);
  const state = stale ? 'failed' : doc.status;
  return {
    id: doc._id,
    kind: 'product',
    state,
    startedAt: doc.startedAt ?? null,
    ...(state !== 'ready' && (doc.preview?.name || doc.preview?.image) && { preview: { name: doc.preview.name ?? null, image: doc.preview.image ?? null } }),
    ...(state === 'ready' && { result: { ...doc.data, fetchedAt: doc.fetchedAt, cached } }),
    ...(state === 'failed' && { error: stale ? TIMED_OUT : doc.error }),
  };
}

/**
 * One product by its id. `name`: the product's Arabic name from the shared link (crawlora names it in English only).
 */
async function loadProduct(goodsId, { name } = {}) {
  const { product } = await fetchProduct(goodsId);
  return { kind: 'product', product: name ? { ...product, name } : product };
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
    const ready = { status: 'ready', kind: data.kind, data, fetchedAt, expiresAt: new Date(fetchedAt.getTime() + KEEP_MS) };
    await SheinCache.updateOne({ _id: id, startedAt }, { $set: ready, $unset: { error: 1 } });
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

export async function startLookup(link, { fresh = false } = {}) {
  const target = await inspectSheinLink(link);
  if (target.kind === 'bag') throw bagRefused();
  if (target.country && target.country !== SHEIN_STORE.country) throw wrongStore(target);
  if (target.kind !== 'product') throw noProduct();

  const load = () => loadProduct(target.goodsId, { name: target.preview?.name });
  return start(productId(target.goodsId), 'product', load, { fresh, preview: target.preview ?? null });
}

export function startProduct(goodsId, { fresh = false } = {}) {
  return start(productId(goodsId), 'product', () => loadProduct(goodsId), { fresh });
}

export async function readJob(id) {
  const doc = await SheinCache.findById(id).lean();
  if (!doc) throw new ApiError(404, 'القراية دي مبقتش موجودة — الصق اللينك تاني', undefined, 'SHEIN_JOB_GONE');
  return jobOf(doc);
}

export async function sheinStatus({ withKey = false } = {}) {
  const [settings, key] = await Promise.all([getSettings(), providerKey('crawlora')]);
  return {
    connected: Boolean(key.key),
    rate: settings.sarRate,
    /** «خطط الديبوزيت»: the deposit asked first → its riyal rate (the quotes show the total under each). */
    plans: settings.depositPlans,
    store: SHEIN_STORE,
    // for the owner: the key's last characters — never the key itself
    ...(withKey && { key: { hint: key.hint, updatedAt: key.updatedAt, unreadable: key.unreadable } }),
  };
}

/** The owner sets crawlora's key from the dashboard, or removes it. The readings that failed with the old key are forgotten. */
export async function setSheinKey(apiKey, adminId) {
  await (apiKey ? saveProviderKey('crawlora', apiKey, adminId) : removeProviderKey('crawlora'));
  await SheinCache.deleteMany({ status: 'failed' });
}
