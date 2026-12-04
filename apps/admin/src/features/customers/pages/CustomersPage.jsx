import { Link, useNavigate } from 'react-router';
import { ChevronLeft, Link2 } from 'lucide-react';
import { CHANNEL_META, TRAFFIC_CHANNELS, UNKNOWN_CHANNEL, formatDate, formatNumber, formatPhone, formatRelative } from '@3allmoda/shared';
import {
  Button,
  Card,
  ErrorAlert,
  FilterTabs,
  LoadMore,
  Ltr,
  PageHeader,
  SearchInput,
  Skeleton,
  cn,
  useDisclosure,
  useDocumentTitle,
  useInfiniteList,
} from '@3allmoda/ui';
import { useGetCustomersListInfiniteQuery, useGetCustomersSummaryQuery } from '../customersApi';
import { useUrlState } from '../../../hooks/useUrlState';
import { ChannelIcon, SourceLabel } from '../tracking/ChannelIcon';
import { LastSeen, OnlineDot, PresenceAvatar } from '../tracking/Presence';
import { TrackingLinksDialog } from '../tracking/TrackingLinksDialog';

/** ?show= '' (everyone) · 'online' (on the site now) · a channel ('instagram'…, 'unknown') */
const DEFAULT_FILTERS = { q: '', show: '' };
const SHOW_VALUES = new Set(['online', ...TRAFFIC_CHANNELS, UNKNOWN_CHANNEL]);
const PAGE_SIZE = 25;

/** The counters refresh every minute while the page is on screen; nothing while it's in the background. */
const SUMMARY_LIVE = { pollingInterval: 60_000, skipPollingIfUnfocused: true };
/** «Online now» is a live list: refreshed every 30 seconds while it's on screen. */
const ONLINE_LIVE = { pollingInterval: 30_000, skipPollingIfUnfocused: true };

function AccountState({ active }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold', active ? 'text-ink-soft' : 'text-rose-700')}>
      <span className={cn('size-1.5 rounded-full', active ? 'bg-ink-muted/50' : 'bg-rose-500')} />
      {active ? 'مفعّل' : 'موقوف'}
    </span>
  );
}

function filterTabs(summary, show) {
  const sources = Object.entries(summary?.sources ?? {}).sort(([, a], [, b]) => b - a);
  // a source opened from a link keeps its chip even when it has no customers yet
  if (show && show !== 'online' && !sources.some(([channel]) => channel === show)) sources.push([show, 0]);
  return [
    { value: '', label: 'كل العملاء', count: summary?.total },
    {
      value: 'online',
      label: (
        <>
          <OnlineDot className="size-2" />
          نشط دلوقتي
        </>
      ),
      count: summary?.online,
    },
    ...sources.map(([channel, count]) => ({
      value: channel,
      label: (
        <>
          <ChannelIcon channel={channel} size="xs" />
          {CHANNEL_META[channel].label}
        </>
      ),
      count,
    })),
  ];
}

function listSummary(total, shown, show) {
  const what = show === 'online' ? ' نشط دلوقتي' : show ? ` جه من ${CHANNEL_META[show].label}` : '';
  const more = total > shown ? ` · معروض ${formatNumber(shown)} — كمّل نزول وهيظهر الباقي` : '';
  return `${formatNumber(total)} عميل${what}${more}`;
}

export default function CustomersPage() {
  useDocumentTitle('العملاء');
  const navigate = useNavigate();
  const links = useDisclosure();
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  const show = SHOW_VALUES.has(filters.show) ? filters.show : '';

  const summary = useGetCustomersSummaryQuery(undefined, SUMMARY_LIVE);
  // customers arrive 25 at a time while scrolling — fast even with hundreds of thousands of accounts
  const customers = useInfiniteList(
    useGetCustomersListInfiniteQuery(
      {
        limit: PAGE_SIZE,
        ...(filters.q && { q: filters.q }),
        ...(show === 'online' ? { online: '1' } : show && { source: show }),
      },
      show === 'online' ? ONLINE_LIVE : undefined,
    ),
  );
  const items = customers.items ?? [];

  return (
    <>
      <PageHeader
        title="العملاء"
        description="كل العملاء: جم منين، مين فاتح الموقع دلوقتي، وعدد طلبات كل عميل."
        actions={
          <>
            <SearchInput defaultValue={filters.q} onSearch={(q) => setFilters({ q })} placeholder="الاسم أو رقم الموبايل" className="w-full sm:w-72" />
            <Button variant="secondary" icon={Link2} onClick={links.open}>
              لينكات التتبع
            </Button>
          </>
        }
      />
      <TrackingLinksDialog open={links.isOpen} onClose={links.close} />

      <FilterTabs items={filterTabs(summary.data, show)} value={show} onChange={(value) => setFilters({ show: value })} className="mb-4" />

      {customers.isError && !customers.items ? (
        <ErrorAlert error={customers.error} onRetry={customers.refetch} />
      ) : (
        <Card className={cn('@container overflow-hidden p-2 transition-opacity sm:p-3', customers.isRefreshing && 'opacity-70')}>
          {customers.isLoading ? (
            <div className="space-y-2 p-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="py-12 text-center text-sm text-ink-muted">
              {show === 'online' && !filters.q ? 'مفيش عملاء فاتحين الموقع دلوقتي.' : 'مفيش عملاء بالبحث ده.'}
            </p>
          ) : (
            <>
              <table className="hidden w-full text-sm @4xl:table">
                <thead>
                  <tr className="border-b border-line text-xs text-ink-muted">
                    <th className="px-4 py-3 text-start font-semibold">العميل</th>
                    <th className="px-4 py-3 text-start font-semibold">جه منين</th>
                    <th className="px-4 py-3 text-start font-semibold">آخر ظهور</th>
                    <th className="px-4 py-3 text-start font-semibold">الزيارات</th>
                    <th className="px-4 py-3 text-start font-semibold">الطلبات</th>
                    <th className="px-4 py-3 text-start font-semibold">اتسجّل</th>
                    <th className="px-4 py-3 text-start font-semibold">الحساب</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {items.map((customer) => (
                    <tr key={customer.id} onClick={() => navigate(`/customers/${customer.id}`)} className="group cursor-pointer transition hover:bg-blush-50/40">
                      <td className="px-4 py-3">
                        <Link
                          to={`/customers/${customer.id}`}
                          onClick={(event) => event.stopPropagation()}
                          className="flex items-center gap-3 hover:text-blush-700"
                        >
                          <PresenceAvatar name={customer.name} onlineUntil={customer.onlineUntil} className="size-9" />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold">{customer.name}</span>
                            <Ltr className="text-xs text-ink-muted">{formatPhone(customer.phone)}</Ltr>
                          </span>
                        </Link>
                      </td>
                      <td className="max-w-44 px-4 py-3">
                        <SourceLabel source={customer.source} className="font-semibold" />
                      </td>
                      <td className="px-4 py-3">
                        <LastSeen onlineUntil={customer.onlineUntil} lastSeenAt={customer.lastSeenAt} />
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">{formatNumber(customer.visits)}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold tabular-nums">{customer.ordersCount}</span>
                        {customer.lastOrderAt && <span className="block text-xs text-ink-muted">آخر طلب {formatRelative(customer.lastOrderAt)}</span>}
                      </td>
                      <td className="px-4 py-3 text-ink-soft">{formatDate(customer.createdAt)}</td>
                      <td className="px-4 py-3">
                        <AccountState active={customer.isActive} />
                      </td>
                      <td className="px-2">
                        <ChevronLeft className="size-4 text-ink-muted transition group-hover:text-blush-600" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="space-y-2 @4xl:hidden">
                {items.map((customer) => (
                  <li key={customer.id}>
                    <Link to={`/customers/${customer.id}`} className="flex items-center gap-3 rounded-2xl border border-line/80 bg-white p-3.5">
                      <PresenceAvatar name={customer.name} onlineUntil={customer.onlineUntil} />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-semibold">{customer.name}</span>
                          <LastSeen onlineUntil={customer.onlineUntil} lastSeenAt={customer.lastSeenAt} className="shrink-0 text-xs" />
                        </p>
                        <p className="mt-1 flex items-center gap-2 text-xs text-ink-muted">
                          <SourceLabel source={customer.source} size="xs" className="min-w-0 font-semibold text-ink-soft" />
                          <span className="shrink-0">· {customer.ordersCount} طلب</span>
                          {!customer.isActive && <span className="shrink-0 font-semibold text-rose-700">· موقوف</span>}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <LoadMore
            hasMore={customers.hasMore}
            loading={customers.isLoadingMore}
            failed={customers.isError}
            onLoadMore={customers.loadMore}
            endText={items.length > PAGE_SIZE ? 'ده آخر عميل في القائمة.' : undefined}
          />
        </Card>
      )}

      {customers.total != null && <p className="mt-3 text-sm text-ink-muted">{listSummary(customers.total, items.length, show)}</p>}
    </>
  );
}
