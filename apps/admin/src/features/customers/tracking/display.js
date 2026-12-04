import { Monitor, MonitorSmartphone, Smartphone, Tablet, Tv } from 'lucide-react';
import { UNKNOWN_CHANNEL, channelLabel, formatRelative } from '@3allmoda/shared';

/** How tracking data reads in the dashboard (shared by the customer list, the customer page and the visits log). */

/**
 * «Online now» = the lease (onlineUntil) hasn't run out on the server's clock. Checked against the shared ticking
 * clock (useNow), so a customer who leaves turns grey by himself — no request needed.
 */
export const isOnline = (onlineUntil, now) => Boolean(onlineUntil) && Date.parse(onlineUntil) > now;

/** "من لحظات", "قبل 5 دقائق", "أمس" */
export function seenAgo(value, now) {
  const at = Date.parse(value);
  return now - at < 60_000 ? 'من لحظات' : formatRelative(Math.min(at, now), now);
}

/** "إنستجرام", the name in a custom link ("mona_blog"), or the site that linked to us ("some-blog.com"). */
export function sourceName(source) {
  const channel = source?.channel ?? UNKNOWN_CHANNEL;
  if (channel === 'referral' && source.label) return source.label;
  return channelLabel(channel, source?.label);
}

export const DEVICE_ICONS = { phone: Smartphone, tablet: Tablet, desktop: Monitor, tv: Tv, other: MonitorSmartphone };

/** formatCount(n, DEVICES) → "جهاز واحد", "جهازين", "3 أجهزة" */
export const DEVICES = { one: 'جهاز واحد', two: 'جهازين', few: 'أجهزة', many: 'جهاز' };
