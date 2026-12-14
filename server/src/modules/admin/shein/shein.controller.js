import { z } from 'zod';
import { ACTIVITY, PERMISSIONS as P, sheinGoodsIdSchema } from '@3allmoda/shared';
import { getSettings, updateSettings } from '../../../services/settings.js';
import { logActivity } from '../../../services/activity.js';
import { JOB_ID, readJob, setSheinKey, sheinStatus, startLookup, startProduct } from '../../../services/shein/index.js';

export const goodsParams = z.object({ goodsId: sheinGoodsIdSchema });
export const freshBody = z.strictObject({ fresh: z.boolean().optional() });
export const jobParams = z.object({ id: z.string().regex(JOB_ID, 'قراية غير صالحة') });

/** GET /admin/shein — is the service connected, the riyal rate (+ the key's hint for the owner). */
export async function status(req, res) {
  res.json(await sheinStatus({ withKey: req.admin.permissions.includes(P.SETTINGS_MANAGE) }));
}

/**
 * POST /admin/shein/lookup { link, fresh? } — starts reading a product (or joins / returns it). A bag link is refused:
 * one product at a time.
 */
export async function lookup(req, res) {
  const { link, fresh } = req.validated.body;
  res.json({ job: await startLookup(link, { fresh }) });
}

/** POST /admin/shein/products/:goodsId { fresh? } — one product by its id: another colour. */
export async function product(req, res) {
  res.json({ job: await startProduct(req.validated.params.goodsId, { fresh: req.validated.body.fresh }) });
}

/** GET /admin/shein/jobs/:id — where a reading is (the page asks every second or two while it is pending). */
export async function job(req, res) {
  res.json({ job: await readJob(req.validated.params.id) });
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

/** PATCH /admin/shein/key { apiKey } — crawlora's key, pasted by the owner (saved encrypted, never sent back). */
export async function setKey(req, res) {
  await setSheinKey(req.validated.body.apiKey, req.admin._id);
  await logActivity(req.admin, ACTIVITY.SETTINGS_UPDATED, { details: { changed: ['crawloraApiKey'] } });
  res.json(await sheinStatus({ withKey: true }));
}

/** DELETE /admin/shein/key — forget crawlora's key (SHEIN can't be read until a new one is set). */
export async function removeKey(req, res) {
  await setSheinKey(null);
  await logActivity(req.admin, ACTIVITY.SETTINGS_UPDATED, { details: { changed: ['crawloraApiKey'] } });
  res.json(await sheinStatus({ withKey: true }));
}
