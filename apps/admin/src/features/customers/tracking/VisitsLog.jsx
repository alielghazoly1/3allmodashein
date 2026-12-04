import { useMemo } from 'react';
import { MapPin, MonitorSmartphone } from 'lucide-react';
import { cairoDayKey, deviceName, deviceSoftware, formatDayLabel, formatTime, formatTimeSpent } from '@3allmoda/shared';
import { LoadMore, Skeleton, cn, useInfiniteList, useNow } from '@3allmoda/ui';
import { QUIET, useGetCustomerVisitsInfiniteQuery } from '../customersApi';
import { SourceLabel } from './ChannelIcon';
import { Country } from './Country';
import { DEVICE_ICONS } from './display';
import { OnlineDot } from './Presence';

const PAGE_SIZE = 20;

/** Consecutive visits grouped under their day: النهارده / امبارح / 12 نوفمبر 2026. */
function byDay(visits) {
  const days = [];
  for (const visit of visits) {
    const key = cairoDayKey(visit.startedAt);
    if (days.at(-1)?.key !== key) days.push({ key, at: visit.startedAt, visits: [] });
    days.at(-1).visits.push(visit);
  }
  return days;
}

function VisitRow({ visit, now }) {
  const DeviceIcon = DEVICE_ICONS[visit.device?.type] ?? MonitorSmartphone;
  const software = deviceSoftware(visit.device);
  const liveSeconds = (now - Date.parse(visit.startedAt)) / 1000;

  return (
    <li className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 px-3 py-3 text-sm @2xl:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,0.7fr)] @2xl:items-center">
      <div className="row-span-3 @2xl:row-span-1">
        <time dateTime={visit.startedAt} className="block font-bold text-ink">
          {formatTime(visit.startedAt)}
        </time>
        {visit.live ? (
          <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
            <OnlineDot className="size-2" />
            لسه فاتح
          </span>
        ) : (
          <span className="mt-0.5 block text-xs text-ink-muted">{formatTimeSpent(visit.durationSec)}</span>
        )}
        {visit.live && <span className="block text-xs text-ink-muted">{formatTimeSpent(liveSeconds)}</span>}
      </div>
      <SourceLabel source={visit.source} withMedium className="font-semibold" />
      <span className="flex min-w-0 items-center gap-2 text-ink-soft">
        <DeviceIcon className="size-4 shrink-0 text-ink-muted" aria-hidden />
        {/* each line takes its own text's direction, so a long English name is cut at its end, not its brand */}
        <span className="min-w-0 flex-1">
          <span dir="auto" className="block truncate text-right font-semibold text-ink">
            {deviceName(visit.device) ?? 'جهاز مش معروف'}
          </span>
          {software && (
            <span dir="auto" className="block truncate text-right text-xs">
              {software}
            </span>
          )}
        </span>
      </span>
      <span className="flex min-w-0 items-center gap-2 text-ink-soft">
        <MapPin className="size-4 shrink-0 text-ink-muted" aria-hidden />
        <span className="sr-only">البلد: </span>
        <Country code={visit.country} className="min-w-0" />
      </span>
    </li>
  );
}

/**
 * «سجل الزيارات» (opened on the customer's page) — every time the customer opened the site: when, how long, where they
 * came from, on which device and in which country.
 */
export function VisitsLog({ customerId }) {
  const visits = useInfiniteList(useGetCustomerVisitsInfiniteQuery({ id: customerId, limit: PAGE_SIZE }, QUIET));
  const now = useNow();
  const days = useMemo(() => byDay(visits.items ?? []), [visits.items]);

  return (
    <div className={cn('@container transition-opacity', visits.isRefreshing && 'opacity-70')}>
      <div className="px-2 pt-1 pb-2 sm:px-3">
        {visits.isLoading ? (
          <div className="space-y-2 p-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : !days.length ? (
          <p className="py-10 text-center text-sm text-ink-muted">{visits.isError ? 'مقدرناش نجيب الزيارات — جرّب تاني.' : 'لسه مفيش زيارات.'}</p>
        ) : (
          days.map((day) => (
            <section key={day.key} aria-label={formatDayLabel(day.at, now)}>
              <h3 className="px-3 pt-3 pb-1 text-xs font-bold text-ink-muted">{formatDayLabel(day.at, now)}</h3>
              <ul className="divide-y divide-line/60">
                {day.visits.map((visit) => (
                  <VisitRow key={visit.id} visit={visit} now={now} />
                ))}
              </ul>
            </section>
          ))
        )}
        <LoadMore
          hasMore={visits.hasMore}
          loading={visits.isLoadingMore}
          failed={visits.isError}
          onLoadMore={visits.loadMore}
          endText={(visits.items?.length ?? 0) > PAGE_SIZE ? 'دي أقدم زيارة متسجلة.' : undefined}
        />
      </div>
    </div>
  );
}
