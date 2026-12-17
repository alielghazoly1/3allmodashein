import { useState } from 'react';
import { PackageCheck, PackageX, Plus } from 'lucide-react';
import { ORDERS, formatCount, formatNumber } from '@3allmoda/shared';
import { Button, EmptyState, ErrorAlert, FilterTabs, LoadMore, PageHeader, SearchInput, Skeleton, cn, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { useGetShortagesListInfiniteQuery, useGetShortagesSummaryQuery } from '../shortagesApi';
import { ShortageOrderCard } from '../components/ShortageOrderCard';
import { NewShortageDialog } from '../components/NewShortageDialog';
import { useUrlState } from '../../../hooks/useUrlState';

const DEFAULT_FILTERS = { state: 'open', q: '' };
const LIVE = { pollingInterval: 60_000, skipPollingIfUnfocused: true };
const PAGE_SIZE = 20;

const EMPTY = {
  open: { icon: PackageCheck, title: 'مفيش نواقص مفتوحة 👌', description: 'كل الطلبات اللي فيها حاجة ناقصة اتحلت. لو لقيت حاجة ناقصة في طلب، سجّلها من «سجّل نقص».' },
  resolved: { icon: PackageX, title: 'لسه مفيش نواقص اتحلت', description: 'أول ما نقص يتحل، الطلب بتاعه هيظهر هنا ومعاه اتحل إزاي ومين حلّه.' },
};

/**
 * «النواقص» — for anyone working in the company: the orders with something missing, each with its shortages (what,
 * how many, who wrote it), settled right here with how. «لسه متحلتش» first; «اتحلت» keeps what was done. Newest
 * orders first, 20 at a time. A shortage can be written for any order in our warehouse or after, from «سجّل نقص».
 */
export default function ShortagesPage() {
  useDocumentTitle('النواقص');
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  const [adding, setAdding] = useState(false);
  const state = filters.state === 'resolved' ? 'resolved' : 'open';
  const orders = useInfiniteList(useGetShortagesListInfiniteQuery({ limit: PAGE_SIZE, state, ...(filters.q && { q: filters.q }) }, LIVE));
  const { data: summary } = useGetShortagesSummaryQuery(undefined, LIVE);

  const tabs = [
    { value: 'open', label: 'لسه متحلتش', count: summary?.open },
    { value: 'resolved', label: 'اتحلت', count: summary?.resolved },
  ];
  const empty = EMPTY[state];

  return (
    <>
      <PageHeader
        title="النواقص"
        description="الطلبات اللي فيها حاجة ناقصة — أي حد في الشركة يسجّل النقص ويعلّم إنه اتحل وإزاي، وكل حاجة بتتسجل باسم اللي عملها. للفريق بس، العميل مش بيشوفها."
        actions={
          <>
            <SearchInput defaultValue={filters.q} onSearch={(q) => setFilters({ q })} placeholder="رقم الطلب أو اللي ناقص" className="w-full sm:w-72" />
            <Button variant="danger" icon={Plus} onClick={() => setAdding(true)}>
              سجّل نقص
            </Button>
          </>
        }
      />

      <FilterTabs items={tabs} value={state} onChange={(value) => setFilters({ state: value })} className="mb-4" />

      {orders.isError && !orders.items ? (
        <ErrorAlert error={orders.error} onRetry={orders.refetch} />
      ) : orders.isLoading || !orders.items ? (
        <ul className="grid gap-3 lg:grid-cols-2" aria-busy>
          {[0, 1, 2, 3].map((key) => (
            <li key={key}>
              <Skeleton className="h-56 rounded-3xl" />
            </li>
          ))}
        </ul>
      ) : orders.items.length === 0 ? (
        <EmptyState
          icon={filters.q ? PackageX : empty.icon}
          title={filters.q ? 'مفيش نتايج' : empty.title}
          description={filters.q ? 'مفيش طلب فيه نواقص بالرقم ده أو الكلام ده.' : empty.description}
        />
      ) : (
        <div className={cn('transition-opacity', orders.isRefreshing && 'opacity-70')}>
          <ul className="grid items-start gap-3 lg:grid-cols-2">
            {orders.items.map((order) => (
              <ShortageOrderCard key={order.id} order={order} />
            ))}
          </ul>
          <LoadMore hasMore={orders.hasMore} loading={orders.isLoadingMore} failed={orders.isError} onLoadMore={orders.loadMore} />
          {orders.total != null && (
            <p className="mt-3 text-center text-xs text-ink-muted">
              {formatCount(orders.total, ORDERS)}
              {orders.total > orders.items.length && ` · معروض ${formatNumber(orders.items.length)} — كمّل نزول وهيظهر الباقي`}
            </p>
          )}
        </div>
      )}

      {adding && <NewShortageDialog onClose={() => setAdding(false)} />}
    </>
  );
}
