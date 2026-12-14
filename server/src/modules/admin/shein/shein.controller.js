import { z } from 'zod';
import { ACTIVITY, PERMISSIONS as P, sheinGoodsIdSchema } from '@3allmoda/shared';
import { getSettings, updateSettings } from '../../../services/settings.js';
import { logActivity } from '../../../services/activity.js';
import { PROVIDERS } from '../../../services/shein/apiKey.js';
import { JOB_ID, readJob, setProviderKey, sheinQuota, sheinStatus, startLookup, startProduct } from '../../../services/shein/index.js';

/** The activity log's name of each key (packages/shared SETTINGS_LABELS). */
const KEY_SETTING = { omkar: 'sheinApiKey', crawlora: 'crawloraApiKey' };

export const goodsParams = z.object({ goodsId: sheinGoodsIdSchema });
export const freshBody = z.strictObject({ fresh: z.boolean().optional() });
export const jobParams = z.object({ id: z.string().regex(JOB_ID, 'قراية غير صالحة') });

/** GET /admin/shein — is the service connected, the riyal rate, the plan's calls left (+ the key's hint for the owner). */
export async function status(req, res) {
  res.json(await sheinStatus({ withKey: req.admin.permissions.includes(P.SETTINGS_MANAGE) }));
}

/** A reading, and once it is over the plan's new count (the page updates its counter). */
const answer = async (job) => ({ job, ...(job.state !== 'pending' && { quota: await sheinQuota() }) });

/**
 * POST /admin/shein/lookup { link, fresh?, productOnly? } — starts reading a product or a shared bag (or joins /
 * returns it). productOnly: the customers' tool, tried here first — products only, a bag link is refused.
 */
export async function lookup(req, res) {
  const { link, fresh, productOnly } = req.validated.body;
  res.json(await answer(await startLookup(link, { fresh, productOnly })));
}

/** POST /admin/shein/products/:goodsId { fresh? } — one product: another colour, or the sizes of a bag item. */
export async function product(req, res) {
  res.json(await answer(await startProduct(req.validated.params.goodsId, { fresh: req.validated.body.fresh })));
}

/** GET /admin/shein/jobs/:id — where a reading is (the page asks every few seconds while it is pending). */
export async function job(req, res) {
  res.json(await answer(await readJob(req.validated.params.id)));
}

/** PATCH /admin/shein/rate { sarRate } — one riyal in pounds (a site setting: logged like the other settings). */
export async function setRate(req, res) {
  const { sarRate } = req.validated.body;
  const before = await getSettings();
  const settings = await updateSettings({ sarRate }, req.admin._id);
  if (before.sarRate !== settings.sarRate) {
    await logActivity(req.admin, ACTIVITY.SETTINGS_UPDATED, { details: { changed: ['sarRate'] } });
  }
  res.json({ rate: settings.sarRate });
}

export const providerParams = z.object({ provider: z.enum(PROVIDERS) });

/** PATCH /admin/shein/keys/:provider { apiKey } — a provider's key, pasted by the owner (saved encrypted, never sent back). */
export async function setKey(req, res) {
  const { provider } = req.validated.params;
  await setProviderKey(provider, req.validated.body.apiKey, req.admin._id);
  await logActivity(req.admin, ACTIVITY.SETTINGS_UPDATED, { details: { changed: [KEY_SETTING[provider]] } });
  res.json(await sheinStatus({ withKey: true }));
}

/** DELETE /admin/shein/keys/:provider — forget the dashboard's key (omkar: the server's SHEIN_API_KEY is used again). */
export async function removeKey(req, res) {
  const { provider } = req.validated.params;
  await setProviderKey(provider, null);
  await logActivity(req.admin, ACTIVITY.SETTINGS_UPDATED, { details: { changed: [KEY_SETTING[provider]] } });
  res.json(await sheinStatus({ withKey: true }));
}
