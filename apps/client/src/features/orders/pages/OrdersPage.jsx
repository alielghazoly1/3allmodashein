import { useState } from 'react';
import { Link } from 'react-router';
import { PackageSearch, Plus, ShoppingBag } from 'lucide-react';
import { formatCount } from '@3allmoda/shared';
import { Button, Card, EmptyState, ErrorAlert, FilterTabs, LoadMore, PageHeader, Skeleton, cn, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { useGetMyOrdersListInfiniteQuery } from '../ordersApi';
import { useAuth } from '../../auth/useAuth';
import { OrderCard } from '../components/OrderCard';
import { HowItWorks } from '../components/HowItWorks';

/** formatCount(n, ACTIVE_ORDERS) → "طلب واحد جاري", "طلبين جاريين", "5 طلبات جارية", "12 طلب جاري" */
const ACTIVE_ORDERS = Object.freeze({ one: 'طلب واحد جاري', two: 'طلبين جاريين', few: 'طلبات جارية', many: 'طلب جاري' });

const SCOPES = [
  { value: 'all', label: 'الكل' },
  { value: 'active', label: 'جارية' },
  { value: 'delivered', label: 'اتوصلت' },
  { value: 'rejected', label: 'محتاجة وصل جديد' },
];

function OrdersSkeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-3xl border border-line/80 bg-white p-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <Skeleton className="mt-3 h-4 w-56" />
          <Skeleton className="mt-4 h-1.5 w-full" />
        </div>
      ))}
    </div>
  );
}

export default function OrdersPage() {
  useDocumentTitle('طلباتي');
  const { user } = useAuth();
  const [scope, setScope] = useState('all');
  // 10 orders at a time — more load by themselves while scrolling
  const orders = useInfiniteList(
    useGetMyOrdersListInfiniteQuery(
      { limit: 10, scope },
      { pollingInterval: 60_000, skipPollingIfUnfocused: true }, // statuses refresh by themselves
    ),
  );
  const counts = orders.firstPage?.counts;
  const hasAnyOrder = (counts?.all ?? 0) > 0;

  let content;
  if (orders.isLoading) content = <OrdersSkeleton />;
  else if (orders.isError && !orders.items) content = <ErrorAlert error={orders.error} title="مقدرناش نجيب طلباتك" onRetry={orders.refetch} />;
  else if (!hasAnyOrder)
    content = (
      <div className="space-y-6">
        <Card>
          <EmptyState
            icon={ShoppingBag}
            title="لسه مفيش طلبات"
            description="ارفع صورة وصل الدفع ولينكات منتجاتك من SHEIN، وإحنا هنأكد طلبك ونتابعه معاك لحد ما يوصلك."
            action={
              <Button as={Link} to="/orders/new" icon={Plus} size="lg">
                أكّد طلبك الأول
              </Button>
            }
          />
        </Card>
        <section>
          <h2 className="mb-3 text-sm font-bold text-ink-soft">رحلة طلبك معانا</h2>
          <HowItWorks />
        </section>
      </div>
    );
  else
    content = (
      <div className="space-y-4">
        <FilterTabs
          items={SCOPES.map((item) => ({ ...item, count: counts?.[item.value] }))}
          value={scope}
          onChange={setScope}
        />
        {orders.items.length === 0 ? (
          <Card>
            <EmptyState icon={PackageSearch} title="مفيش طلبات هنا" description="جرّب تبويب تاني." />
          </Card>
        ) : (
          <div className={cn('space-y-3 transition-opacity', orders.isRefreshing && 'opacity-70')}>
            {orders.items.map((order) => (
              <OrderCard key={order.id} order={order} />
            ))}
          </div>
        )}
        <LoadMore hasMore={orders.hasMore} loading={orders.isLoadingMore} failed={orders.isError} onLoadMore={orders.loadMore} />
      </div>
    );

  return (
    <>
      <PageHeader
        title={`أهلاً ${user?.name.split(' ')[0] ?? ''} 👋`}
        description={
          !hasAnyOrder
            ? 'هنا تقدر تتابع كل طلباتك ووصلت لحد فين.'
            : counts.active > 0
              ? `عندك ${formatCount(counts.active, ACTIVE_ORDERS)} — تابع كل طلب وصل لحد فين.`
              : 'كل طلباتك خلصت — تقدر تأكد طلب جديد في أي وقت.'
        }
        actions={
          <span className="hidden sm:block">
            <Button as={Link} to="/orders/new" icon={Plus}>
              تأكيد طلب جديد
            </Button>
          </span>
        }
      />
      {content}
    </>
  );
}
