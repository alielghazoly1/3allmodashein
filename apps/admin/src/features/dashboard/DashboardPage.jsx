import { Suspense, lazy } from 'react';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { PERMISSIONS as P, ROLE_META } from '@3allmoda/shared';
import { Button, Card, CardHeader, Skeleton, useDocumentTitle } from '@3allmoda/ui';
import { useAuth, usePermissions } from '../auth/useAuth';
import { useGetOrdersQuery, useGetOrdersSummaryQuery } from '../orders/ordersApi';
import { useGetBatchesSummaryQuery } from '../batches/batchesApi';
import { OrdersTable } from '../orders/components/OrdersTable';
import { Can } from '../../components/RequirePermission';
import { WorkQueue } from './components/WorkQueue';

// Charts are only downloaded by admins who can see the money stats.
const OwnerOverview = lazy(() => import('./components/OwnerOverview'));

const RECENT = { limit: 6 };

export default function DashboardPage() {
  useDocumentTitle('الرئيسية');
  const { user } = useAuth();
  const { can } = usePermissions();
  const { data: summary, isLoading } = useGetOrdersSummaryQuery(undefined, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const { data: batches } = useGetBatchesSummaryQuery(undefined, { pollingInterval: 60_000, skipPollingIfUnfocused: true, skip: !can(P.TRACKING_MANAGE) });
  const recent = useGetOrdersQuery(RECENT, { pollingInterval: 60_000, skipPollingIfUnfocused: true });

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">أهلاً، {user.name.split(' ')[0]} 👋</h1>
        <p className="mt-1 text-ink-soft">{user.roles.map((role) => ROLE_META[role]?.description).join(' — ')}</p>
      </header>

      <WorkQueue counts={summary?.counts} batchCounts={batches?.counts} isLoading={isLoading} />

      <Can permission={P.STATS_READ}>
        <Suspense fallback={<Skeleton className="h-96 rounded-3xl" />}>
          <OwnerOverview />
        </Suspense>
      </Can>

      <Card>
        <CardHeader
          title="أحدث الطلبات"
          description="آخر الطلبات اللي وصلت من العملاء."
          action={
            <Button as={Link} to="/orders" size="sm" variant="secondary" iconEnd={ArrowLeft}>
              كل الطلبات
            </Button>
          }
        />
        <div className="p-2 sm:p-3">
          <OrdersTable orders={recent.data?.items} isLoading={recent.isLoading} compact />
        </div>
      </Card>
    </div>
  );
}
