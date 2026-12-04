import { ACTIVITY_META, CONVERSATIONS, UNKNOWN_CHANNEL, VISITS, formatCount, formatRelative, formatWaited } from '@3allmoda/shared';
import { useNow } from '@3allmoda/ui';
import { CountBadge } from '../../../components/CollapsibleCard';
import { LATE_MESSAGES, LATE_ORDERS, WAITING_MESSAGES, countLateOrders, supportAttention } from '../attention';
import { ChannelIcon } from '../tracking/ChannelIcon';
import { DEVICES, isOnline, seenAgo, sourceName } from '../tracking/display';
import { OnlineDot } from '../tracking/Presence';

/**
 * The one line each closed section of the customer's page shows, and its badge. Those that depend on the time use
 * the shared clock, so «بقالها ساعتين» and a message turning late stay true while the page is open.
 */

/** «رسائل الدعم»: "رسالة مستنية رد · بقالها 3 ساعات" or "مفيش رسايل مستنية رد · 3 محادثات". */
export function SupportSummary({ support }) {
  const now = useNow();
  if (!support) return null;
  if (!support.total) return 'العميل مبعتش رسايل للدعم';

  const { waiting, late, longestMs } = supportAttention(support, now);
  if (!waiting) return `مفيش رسايل مستنية رد · ${formatCount(support.total, CONVERSATIONS)}`;
  return (
    <span className={late ? 'font-semibold text-rose-700' : 'font-semibold text-amber-800'}>
      {formatCount(waiting, WAITING_MESSAGES)} · {waiting > 1 ? 'أقدمها بقالها' : 'بقالها'} {formatWaited(longestMs)}
    </span>
  );
}

/** «1» on «رسائل الدعم» — red once a message waited too long for the team, amber before. */
export function SupportBadge({ support }) {
  const now = useNow();
  const { waiting, late } = supportAttention(support, now);
  return (
    <CountBadge
      count={waiting}
      tone={late ? 'rose' : 'amber'}
      label={late ? formatCount(late, LATE_MESSAGES) : formatCount(waiting, WAITING_MESSAGES)}
    />
  );
}

/** «طلبات العميل»: how many of them are late. */
export function LateOrdersBadge({ orders }) {
  const now = useNow();
  const late = countLateOrders(orders, now);
  if (!late) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">
      {formatCount(late, LATE_ORDERS)}
    </span>
  );
}

/** «نشاطه على الموقع»: "فاتح الموقع دلوقتي" or "آخر ظهور قبل 3 ساعات". */
export function SiteActivitySummary({ presence }) {
  const now = useNow();
  if (!presence) return null;
  if (presence.online && isOnline(presence.onlineUntil, now)) {
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
        <OnlineDot className="size-2" />
        فاتح الموقع دلوقتي
      </span>
    );
  }
  return presence.lastSeenAt ? `آخر ظهور ${seenAgo(presence.lastSeenAt, now)}` : 'لسه ما فتحش الموقع وهو مسجّل دخول';
}

/** «سجل الزيارات»: "27 زيارة" */
export function VisitsSummary({ presence }) {
  if (!presence) return null;
  return presence.visits ? formatCount(presence.visits, VISITS) : 'لسه مفيش زيارات';
}

/** «جه منين»: [Instagram] إنستجرام */
export function SourceSummary({ source }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <ChannelIcon channel={source?.channel ?? UNKNOWN_CHANNEL} size="sm" className="size-5 rounded-md [&_svg]:size-3" />
      <bdi>{sourceName(source)}</bdi>
    </span>
  );
}

/** «أجهزته» */
export function DevicesSummary({ devices }) {
  return devices ? `مسجّل دخول من ${formatCount(devices, DEVICES)}` : 'مش مسجّل دخول من أي جهاز دلوقتي';
}

/** «مين اتعامل مع العميل»: "آخر حاجة: تأكيد الدفع — مريم · قبل ساعتين" */
export function TeamActivitySummary({ activity }) {
  const [latest] = activity;
  if (!latest) return 'لسه محدش من الفريق عمل أي إجراء للعميل ده';
  const action = ACTIVITY_META[latest.action]?.label ?? 'إجراء';
  return `آخر حاجة: ${action} — ${latest.actor?.name ?? 'حد من الفريق'} · ${formatRelative(latest.at)}`;
}
