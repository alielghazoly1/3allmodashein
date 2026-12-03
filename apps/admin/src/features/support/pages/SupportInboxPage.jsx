import { formatNumber } from '@3allmoda/shared';
import { Card, ErrorAlert, FilterTabs, LoadMore, PageHeader, SearchInput, cn, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { useGetTicketsListInfiniteQuery, useGetTicketsSummaryQuery } from '../supportApi';
import { TicketsList } from '../components/TicketsList';
import { useUrlState } from '../../../hooks/useUrlState';

const DEFAULT_FILTERS = { status: 'open', q: '' };
const LIVE = { pollingInterval: 30_000, skipPollingIfUnfocused: true };
const PAGE_SIZE = 25;

export default function SupportInboxPage() {
  useDocumentTitle('الدعم');
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);

  // conversations arrive 25 at a time while scrolling
  const tickets = useInfiniteList(
    useGetTicketsListInfiniteQuery(
      { limit: PAGE_SIZE, ...(filters.status !== 'all' && { status: filters.status }), ...(filters.q && { q: filters.q }) },
      LIVE,
    ),
  );
  const { data: summary } = useGetTicketsSummaryQuery(undefined, LIVE);

  const tabs = [
    { value: 'open', label: 'مستنية رد', count: summary?.counts.open },
    { value: 'answered', label: 'تم الرد', count: summary?.counts.answered },
    { value: 'closed', label: 'مقفولة', count: summary?.counts.closed },
    { value: 'all', label: 'الكل', count: summary?.total },
  ];

  return (
    <>
      <PageHeader
        title="الدعم وخدمة العملاء"
        description="رسايل العملاء من الموقع — «مستنية رد» مرتبة من الأقدم للأحدث، وجنب كل رد اسم اللي رد."
        actions={
          <SearchInput
            defaultValue={filters.q}
            onSearch={(q) => setFilters({ q })}
            placeholder="رقم العميل، اسمه أو رقم المحادثة"
            className="w-full sm:w-80"
          />
        }
      />

      <FilterTabs items={tabs} value={filters.status} onChange={(status) => setFilters({ status })} className="mb-4" />

      {tickets.isError && !tickets.items ? (
        <ErrorAlert error={tickets.error} onRetry={tickets.refetch} />
      ) : (
        <Card className={cn('p-2 transition-opacity', tickets.isRefreshing && 'opacity-70')}>
          <TicketsList
            tickets={tickets.items}
            isLoading={tickets.isLoading}
            emptyText={filters.q ? 'مفيش محادثات بالبحث ده.' : filters.status === 'open' ? 'مفيش رسايل مستنية رد — برافو 👏' : 'مفيش محادثات هنا.'}
          />
          <LoadMore
            hasMore={tickets.hasMore}
            loading={tickets.isLoadingMore}
            failed={tickets.isError}
            onLoadMore={tickets.loadMore}
            endText={tickets.items?.length > PAGE_SIZE ? 'دي آخر محادثة في القائمة.' : undefined}
          />
        </Card>
      )}

      {tickets.total != null && (
        <p className="mt-3 text-sm text-ink-muted">
          {formatNumber(tickets.total)} محادثة
          {tickets.items && tickets.total > tickets.items.length && ` · معروض ${formatNumber(tickets.items.length)} — كمّل نزول وهيظهر الباقي`}
        </p>
      )}
    </>
  );
}
