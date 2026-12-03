import { Link, useNavigate } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { formatDate, formatNumber, formatPhone, formatRelative } from '@3allmoda/shared';
import { Avatar, Card, ErrorAlert, LoadMore, Ltr, PageHeader, SearchInput, Skeleton, cn, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { useGetCustomersListInfiniteQuery } from '../customersApi';
import { useUrlState } from '../../../hooks/useUrlState';

const DEFAULT_FILTERS = { q: '' };
const PAGE_SIZE = 25;

function ActiveDot({ active }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold', active ? 'text-emerald-700' : 'text-rose-700')}>
      <span className={cn('size-1.5 rounded-full', active ? 'bg-emerald-500' : 'bg-rose-500')} />
      {active ? 'نشط' : 'موقوف'}
    </span>
  );
}

export default function CustomersPage() {
  useDocumentTitle('العملاء');
  const navigate = useNavigate();
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  // customers arrive 25 at a time while scrolling — fast even with hundreds of thousands of accounts
  const customers = useInfiniteList(useGetCustomersListInfiniteQuery({ limit: PAGE_SIZE, ...(filters.q && { q: filters.q }) }));
  const items = customers.items ?? [];

  return (
    <>
      <PageHeader
        title="العملاء"
        description="كل العملاء المسجلين وعدد طلبات كل عميل."
        actions={
          <SearchInput defaultValue={filters.q} onSearch={(q) => setFilters({ q })} placeholder="الاسم أو رقم الموبايل" className="w-full sm:w-80" />
        }
      />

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
            <p className="py-12 text-center text-sm text-ink-muted">مفيش عملاء بالبحث ده.</p>
          ) : (
            <>
              <table className="hidden w-full text-sm @3xl:table">
                <thead>
                  <tr className="border-b border-line text-xs text-ink-muted">
                    <th className="px-4 py-3 text-start font-semibold">العميل</th>
                    <th className="px-4 py-3 text-start font-semibold">الواتساب</th>
                    <th className="px-4 py-3 text-start font-semibold">الطلبات</th>
                    <th className="px-4 py-3 text-start font-semibold">آخر طلب</th>
                    <th className="px-4 py-3 text-start font-semibold">تاريخ التسجيل</th>
                    <th className="px-4 py-3 text-start font-semibold">الحساب</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {items.map((customer) => (
                    <tr key={customer.id} onClick={() => navigate(`/customers/${customer.id}`)} className="group cursor-pointer transition hover:bg-blush-50/40">
                      <td className="px-4 py-3">
                        <Link to={`/customers/${customer.id}`} onClick={(event) => event.stopPropagation()} className="flex items-center gap-3 font-semibold hover:text-blush-700">
                          <Avatar name={customer.name} className="size-9" />
                          {customer.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-ink-soft">
                        <Ltr>{formatPhone(customer.phone)}</Ltr>
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">{customer.ordersCount}</td>
                      <td className="px-4 py-3 text-ink-soft">{customer.lastOrderAt ? formatRelative(customer.lastOrderAt) : '—'}</td>
                      <td className="px-4 py-3 text-ink-soft">{formatDate(customer.createdAt)}</td>
                      <td className="px-4 py-3">
                        <ActiveDot active={customer.isActive} />
                      </td>
                      <td className="px-2">
                        <ChevronLeft className="size-4 text-ink-muted transition group-hover:text-blush-600" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="space-y-2 @3xl:hidden">
                {items.map((customer) => (
                  <li key={customer.id}>
                    <Link to={`/customers/${customer.id}`} className="flex items-center gap-3 rounded-2xl border border-line/80 bg-white p-3.5">
                      <Avatar name={customer.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{customer.name}</p>
                        <p className="text-xs text-ink-muted">
                          <Ltr>{formatPhone(customer.phone)}</Ltr> · {customer.ordersCount} طلب
                        </p>
                      </div>
                      <ActiveDot active={customer.isActive} />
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

      {customers.total != null && (
        <p className="mt-3 text-sm text-ink-muted">
          {formatNumber(customers.total)} عميل
          {customers.total > items.length && ` · معروض ${formatNumber(items.length)} — كمّل نزول وهيظهر الباقي`}
        </p>
      )}
    </>
  );
}
