import { Link } from 'react-router';
import { UserRound } from 'lucide-react';
import { ORDER_STATUS_LIST, PERMISSIONS as P, STATUS_META, formatNumber } from '@3allmoda/shared';
import { Card, ErrorAlert, FilterTabs, LoadMore, PageHeader, SearchInput, cn, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { useGetOrdersListInfiniteQuery, useGetOrdersSummaryQuery } from '../ordersApi';
import { OrdersTable } from '../components/OrdersTable';
import { MemberSelect } from '../../team/components/MemberSelect';
import { useUrlState } from '../../../hooks/useUrlState';
import { usePermissions } from '../../auth/useAuth';

const DEFAULT_FILTERS = { status: '', q: '', by: '' };
const LIVE = { pollingInterval: 30_000, skipPollingIfUnfocused: true };
const PAGE_SIZE = 25;

export default function OrdersPage() {
  useDocumentTitle('الطلبات');
  const { can } = usePermissions();
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  const canFilterByMember = can(P.ADMINS_MANAGE);
  const by = canFilterByMember ? filters.by : '';

  // rows arrive 25 at a time while scrolling (the server never counts or skips the whole collection)
  const orders = useInfiniteList(
    useGetOrdersListInfiniteQuery(
      { limit: PAGE_SIZE, ...(filters.status && { status: filters.status }), ...(filters.q && { q: filters.q }), ...(by && { handledBy: by }) },
      LIVE,
    ),
  );
  const { data: summary } = useGetOrdersSummaryQuery(undefined, LIVE);

  const tabs = [
    { value: '', label: 'الكل', count: summary?.total },
    ...ORDER_STATUS_LIST.map((status) => ({ value: status, label: STATUS_META[status].label, count: summary?.counts[status] })),
  ];

  return (
    <>
      <PageHeader
        title="الطلبات"
        description="كل طلبات العملاء، حالة كل طلب ومين من الفريق اشتغل عليه — بتتحدث تلقائياً."
        actions={
          <SearchInput
            defaultValue={filters.q}
            onSearch={(q) => setFilters({ q })}
            placeholder="رقم الطلب، اسم العميل أو رقمه"
            className="w-full sm:w-80"
          />
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs items={tabs} value={filters.status} onChange={(status) => setFilters({ status })} className="min-w-0" />
        {canFilterByMember && (
          <MemberSelect
            value={by}
            onChange={(member) => setFilters({ by: member })}
            allLabel="اشتغل عليه: كل الفريق"
            prefix="اشتغل عليه: "
            label="فلتر حسب عضو الفريق"
            className="lg:w-64 lg:shrink-0"
          />
        )}
      </div>

      {by && (
        <p className="mb-3 flex items-center gap-1.5 text-sm text-ink-soft">
          <UserRound className="size-4 text-blush-600" aria-hidden />
          الطلبات اللي العضو ده عمل فيها أي خطوة — خطواته متعلّم عليها في عمود «الفريق».
          <Link to={`/team/${by}`} className="font-semibold text-blush-700 hover:underline">
            شغله بالتفصيل
          </Link>
        </p>
      )}

      {orders.isError && !orders.items ? (
        <ErrorAlert error={orders.error} onRetry={orders.refetch} />
      ) : (
        <Card className={cn('p-2 transition-opacity sm:p-3', orders.isRefreshing && 'opacity-70')}>
          <OrdersTable
            orders={orders.items}
            isLoading={orders.isLoading}
            highlight={by || undefined}
            emptyText={filters.q || filters.status || by ? 'مفيش طلبات بالفلتر ده.' : 'لسه مفيش طلبات.'}
          />
          <LoadMore
            hasMore={orders.hasMore}
            loading={orders.isLoadingMore}
            failed={orders.isError}
            onLoadMore={orders.loadMore}
            endText={orders.items?.length > PAGE_SIZE ? 'ده آخر طلب في القائمة.' : undefined}
          />
        </Card>
      )}

      {orders.total != null && (
        <p className="mt-3 text-sm text-ink-muted">
          {formatNumber(orders.total)} طلب
          {orders.items && orders.total > orders.items.length && ` · معروض ${formatNumber(orders.items.length)} — كمّل نزول وهيظهر الباقي`}
        </p>
      )}
    </>
  );
}
