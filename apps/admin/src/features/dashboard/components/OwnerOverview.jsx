import { useState } from 'react';
import { ChartArea, Coins, PackageCheck, Table2, TriangleAlert, UserPlus } from 'lucide-react';
import { ORDERS, formatCount, formatMoney, formatMoneyCompact, formatNumber, formatSar } from '@3allmoda/shared';
import { Alert, Button, Card, CardBody, CardHeader, ErrorAlert, Skeleton, cn } from '@3allmoda/ui';
import { StatTile } from '../../../components/StatTile';
import { useGetOverviewQuery } from '../statsApi';
import { RevenueChart, RevenueTable } from './RevenueChart';
import { StatusBreakdown } from './StatusBreakdown';

const RANGES = [
  { days: 7, label: '7 أيام' },
  { days: 30, label: '30 يوم' },
  { days: 90, label: '3 شهور' },
  { days: 365, label: 'سنة' },
];

/** Period presets — one row above everything they scope. */
function PeriodFilter({ value, onChange }) {
  return (
    <div className="inline-flex rounded-2xl border border-line bg-white p-1 shadow-sm" role="radiogroup" aria-label="الفترة">
      {RANGES.map(({ days, label }) => (
        <button
          key={days}
          type="button"
          role="radio"
          aria-checked={value === days}
          onClick={() => onChange(days)}
          className={cn(
            'rounded-xl px-3.5 py-1.5 text-sm font-semibold transition',
            value === days ? 'bg-ink text-cream-50 shadow-sm' : 'text-ink-soft hover:text-ink',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Money overview for the owner: received (EGP), the orders' prices on SHEIN (SAR), orders per stage. */
export default function OwnerOverview() {
  const [days, setDays] = useState(30);
  const [view, setView] = useState('chart');
  const { data, isLoading, isFetching, isError, error, refetch } = useGetOverviewQuery(days, { pollingInterval: 120_000, skipPollingIfUnfocused: true });

  if (isError) return <ErrorAlert error={error} title="مقدرناش نجيب الأرقام" onRetry={refetch} />;

  const period = data?.finance.period;
  const allTime = data?.finance.allTime;
  const rangeLabel = RANGES.find((range) => range.days === days)?.label;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">المحصّل وأسعار الأوردرات</h2>
        <PeriodFilter value={days} onChange={setDays} />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-44 rounded-3xl" />
          <Skeleton className="h-44 rounded-3xl" />
          <Skeleton className="h-44 rounded-3xl" />
          <Skeleton className="h-44 rounded-3xl" />
        </div>
      ) : (
        <div className={cn('space-y-5 transition-opacity', isFetching && 'opacity-60')}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Hero figure — the one number this view leads with */}
            <Card className="relative overflow-hidden">
              <div className="pointer-events-none absolute inset-0 bg-brand-glow" aria-hidden />
              <CardBody className="relative flex h-full flex-col">
                <p className="text-sm font-semibold text-ink-soft">المحصّل خلال آخر {rangeLabel}</p>
                <p className="mt-4 text-5xl leading-none font-extrabold tracking-tight text-ink">{formatMoneyCompact(period.received)}</p>
                <p className="mt-3 text-sm text-ink-soft">من {formatNumber(period.orders)} طلب مدفوع ومؤكد</p>
                <div className="mt-auto border-t border-line/80 pt-4 text-sm text-ink-muted">
                  الإجمالي من البداية: <b className="text-ink">{formatMoney(allTime.received)}</b>
                </div>
              </CardBody>
            </Card>

            <StatTile label="أسعار الأوردرات بالريال" value={formatSar(period.priceSar)} icon={Coins} hint={`الإجمالي: ${formatSar(allTime.priceSar)}`} />
            <StatTile label="طلبات مؤكدة الدفع" value={formatNumber(period.orders)} icon={PackageCheck} hint={`كل الطلبات: ${formatNumber(data.totalOrders)}`} />
            <StatTile label="عملاء جدد" value={formatNumber(data.customers.new)} icon={UserPlus} hint={`إجمالي العملاء: ${formatNumber(data.customers.total)}`} />
          </div>

          {period.missingPrice > 0 && (
            <Alert tone="warning" icon={TriangleAlert} title={`${formatCount(period.missingPrice, ORDERS)} في الفترة دي من غير سعر بالريال`}>
              سجّل سعر الأوردر بالريال من كارت الدفع في صفحة الطلب عشان الأرقام تبقى كاملة.
            </Alert>
          )}

          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader
                icon={ChartArea}
                title="المحصّل يومياً"
                description="المبالغ اللي اتأكد وصولها، حسب يوم التأكيد."
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={view === 'chart' ? Table2 : ChartArea}
                    onClick={() => setView(view === 'chart' ? 'table' : 'chart')}
                  >
                    {view === 'chart' ? 'عرض كجدول' : 'عرض كرسم'}
                  </Button>
                }
              />
              <CardBody>{view === 'chart' ? <RevenueChart data={data.daily} /> : <RevenueTable data={data.daily} />}</CardBody>
            </Card>

            <Card>
              <CardHeader title="الطلبات حسب المرحلة" description="كل الطلبات الحالية — اضغط على أي مرحلة لعرضها." />
              <CardBody>
                <StatusBreakdown counts={data.counts} />
              </CardBody>
            </Card>
          </div>
        </div>
      )}
    </section>
  );
}
