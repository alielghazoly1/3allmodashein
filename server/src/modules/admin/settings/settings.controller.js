import { ACTIVITY, DEFAULT_AUTO_REPLY } from '@3allmoda/shared';
import { env } from '../../../config/env.js';
import { getSettings, updateSettings } from '../../../services/settings.js';
import { logActivity } from '../../../services/activity.js';

/** The owner's view of the site settings (+ what is used when a field is left empty). */
const toAdminSettings = (settings) => ({
  ...settings,
  defaults: {
    supportWhatsapp: env.SUPPORT_WHATSAPP ?? null,
    supportInstagram: env.SUPPORT_INSTAGRAM,
    autoReplyMessage: DEFAULT_AUTO_REPLY,
  },
});

export async function readSettings(_req, res) {
  res.json({ settings: toAdminSettings(await getSettings()) });
}

export async function saveSettings(req, res) {
  const changes = Object.fromEntries(Object.entries(req.validated.body).filter(([, value]) => value !== undefined));
  const before = await getSettings();
  const settings = await updateSettings(changes, req.admin._id);

  const changed = Object.keys(changes).filter((key) => before[key] !== settings[key]);
  if (changed.length) await logActivity(req.admin, ACTIVITY.SETTINGS_UPDATED, { details: { changed } });

  res.json({ settings: toAdminSettings(settings) });
}
