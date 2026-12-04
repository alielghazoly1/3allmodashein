import { formatCount, formatDateTime } from '@3allmoda/shared';
import { Avatar, cn, useNow } from '@3allmoda/ui';
import { isOnline, seenAgo } from './display';

const DEVICES = { one: 'جهاز', two: 'جهازين', few: 'أجهزة', many: 'جهاز' };

export function OnlineDot({ className }) {
  return (
    <span className={cn('relative inline-flex size-2.5 shrink-0', className)} aria-hidden>
      <span className="absolute inset-0 rounded-full bg-emerald-400 opacity-60 motion-safe:animate-ping" />
      <span className="relative inline-flex size-full rounded-full bg-emerald-500" />
    </span>
  );
}

/** Lists: «● نشط دلوقتي» or «قبل 5 دقائق». */
export function LastSeen({ onlineUntil, lastSeenAt, className }) {
  const now = useNow();
  if (isOnline(onlineUntil, now)) {
    return (
      <span className={cn('inline-flex items-center gap-1.5 font-semibold text-emerald-700', className)}>
        <OnlineDot className="size-2" />
        نشط دلوقتي
      </span>
    );
  }
  if (!lastSeenAt) return <span className={cn('text-ink-muted', className)}>—</span>;
  return (
    <time dateTime={lastSeenAt} title={formatDateTime(lastSeenAt)} className={cn('text-ink-soft', className)}>
      {seenAgo(lastSeenAt, now)}
    </time>
  );
}

/** The customer's avatar, with a green dot while they are on the site. */
export function PresenceAvatar({ name, onlineUntil, className }) {
  const now = useNow();
  return (
    <span className="relative shrink-0">
      <Avatar name={name} className={className} />
      {isOnline(onlineUntil, now) && <span className="absolute -end-0.5 -bottom-0.5 size-3.5 rounded-full bg-emerald-500 ring-2 ring-white" aria-hidden />}
    </span>
  );
}

/** The customer page header: «● نشط دلوقتي على الموقع» or «آخر ظهور قبل 3 ساعات». */
export function PresenceBadge({ presence, className }) {
  const now = useNow();
  if (!presence) return null;

  if (presence.online && isOnline(presence.onlineUntil, now)) {
    return (
      <span
        role="status"
        className={cn('inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-800 ring-1 ring-emerald-200', className)}
      >
        <OnlineDot />
        نشط دلوقتي على الموقع
        {presence.activeDevices > 1 && <span className="font-semibold text-emerald-700">· من {formatCount(presence.activeDevices, DEVICES)}</span>}
      </span>
    );
  }

  return (
    <span
      role="status"
      className={cn('inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink-soft ring-1 ring-line', className)}
    >
      <span className="size-2.5 rounded-full bg-ink-muted/40" aria-hidden />
      {presence.lastSeenAt ? (
        <span>
          مش على الموقع · آخر ظهور{' '}
          <time dateTime={presence.lastSeenAt} title={formatDateTime(presence.lastSeenAt)} className="text-ink">
            {seenAgo(presence.lastSeenAt, now)}
          </time>
        </span>
      ) : (
        'مفتحش الموقع من وقت ما بدأنا نتابع'
      )}
    </span>
  );
}
