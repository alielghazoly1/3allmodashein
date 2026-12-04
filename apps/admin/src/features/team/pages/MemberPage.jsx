import { useParams } from 'react-router';
import { Activity as ActivityIcon, ChartColumn, Clock, History, MessagesSquare, Package, Users } from 'lucide-react';
import {
  ACTIVITY,
  ACTIVITY_LIST,
  ACTIVITY_META,
  ROLE_META,
  cairoStartOfDay,
  formatNumber,
  formatRelative,
  formatTime,
} from '@3allmoda/shared';
import {
  Avatar,
  Card,
  CardBody,
  CardHeader,
  ErrorAlert,
  FilterTabs,
  LoadMore,
  Ltr,
  PageHeader,
  Skeleton,
  TONES,
  cn,
  useDocumentTitle,
  useInfiniteList,
} from '@3allmoda/ui';
import { useGetMemberStatsQuery } from '../teamApi';
import { CountChart } from '../../../components/CountChart';
import { StatTile } from '../../../components/StatTile';
import { useGetActivityListInfiniteQuery } from '../../activity/activityApi';
import { ActivityList, ActivitySkeleton } from '../../activity/components/ActivityList';
import { ACTIVITY_ICONS } from '../../activity/activityIcons';
import { useGetOrdersListInfiniteQuery } from '../../orders/ordersApi';
import { OrdersTable } from '../../orders/components/OrdersTable';
import { useUrlState } from '../../../hooks/useUrlState';

const RANGES = [
  { value: '1', label: 'النهارده', phrase: 'النهارده' },
  { value: '7', label: 'آخر 7 أيام', phrase: 'في آخر 7 أيام' },
  { value: '30', label: 'آخر 30 يوم', phrase: 'في آخر 30 يوم' },
];
const DEFAULT_FILTERS = { days: '1', tab: 'activity', action: '' };
const LIVE = { pollingInterval: 60_000, skipPollingIfUnfocused: true };

function MemberHeader({ member }) {
  return (
    <Card className="mb-5 flex flex-wrap items-center gap-4 p-5">
      <Avatar name={member.name} className="size-14 text-base" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-lg font-bold">
          {member.name}
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-semibold',
              member.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
            )}
          >
            {member.isActive ? 'نشط' : 'موقوف'}
          </span>
        </p>
        <p className="text-sm text-ink-muted">
          <Ltr>@{member.username}</Ltr>
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {member.roles.map((role) => (
            <span key={role} className="rounded-full bg-gold-50 px-2.5 py-1 text-xs font-semibold text-gold-800 ring-1 ring-gold-200/70">
              {ROLE_META[role]?.label}
            </span>
          ))}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:text-end">
        <dt className="text-ink-muted">آخر دخول</dt>
        <dd className="font-semibold">{member.lastLoginAt ? formatRelative(member.lastLoginAt) : 'لسه مدخلش'}</dd>
        <dt className="text-ink-muted">آخر عملية</dt>
        <dd className="font-semibold">{member.lastActionAt ? formatRelative(member.lastActionAt) : 'مفيش'}</dd>
        <dt className="text-ink-muted">كل عملياته</dt>
        <dd className="font-semibold">{formatNumber(member.actionsCount)}</dd>
      </dl>
    </Card>
  );
}

/** How many of each action (payments verified, orders sorted, replies…) — a click filters the list below. */
function ActionBreakdown({ byAction, selected, onSelect }) {
  const rows = ACTIVITY_LIST.filter((action) => byAction[action] > 0).sort((a, b) => byAction[b] - byAction[a]);
  if (!rows.length) return <p className="py-8 text-center text-sm text-ink-muted">مفيش عمليات في الفترة دي.</p>;
  const max = byAction[rows[0]];

  return (
    <ul className="space-y-1">
      {rows.map((action) => {
        const meta = ACTIVITY_META[action];
        const Icon = ACTIVITY_ICONS[action] ?? History;
        const active = selected === action;
        return (
          <li key={action}>
            <button
              type="button"
              onClick={() => onSelect(active ? '' : action)}
              aria-pressed={active}
              className={cn(
                'flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-start transition',
                active ? 'bg-blush-50 ring-1 ring-blush-200' : 'hover:bg-cream-100',
              )}
            >
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', (TONES[meta.tone] ?? TONES.gray).tile)} aria-hidden>
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-semibold text-ink">{meta.label}</span>
                  <b className="shrink-0 text-ink">{formatNumber(byAction[action])}</b>
                </span>
                {/* meter: the unfilled track is a lighter step of the same ramp */}
                <span className="mt-1.5 block h-1.5 rounded-full bg-blush-50" aria-hidden>
                  <span className="block h-full rounded-full bg-blush-600" style={{ width: `${(byAction[action] / max) * 100}%` }} />
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function MemberActivity({ id, from, action, phrase }) {
  const activity = useInfiniteList(useGetActivityListInfiniteQuery({ limit: 30, actor: id, from, ...(action && { action }) }, LIVE));
  if (activity.isLoading) return <ActivitySkeleton />;
  if (activity.isError && !activity.items) return <ErrorAlert error={activity.error} onRetry={activity.refetch} />;
  return (
    <>
      <ActivityList items={activity.items} hide={['actor']} groupByDay emptyText={`معملش ${action ? 'العملية دي' : 'أي عملية'} ${phrase}.`} />
      <LoadMore hasMore={activity.hasMore} loading={activity.isLoadingMore} failed={activity.isError} onLoadMore={activity.loadMore} className="mt-2" />
    </>
  );
}

function MemberOrders({ id, from, phrase }) {
  const orders = useInfiniteList(useGetOrdersListInfiniteQuery({ limit: 25, handledBy: id, handledSince: from }, LIVE));
  if (orders.isError && !orders.items) return <ErrorAlert error={orders.error} onRetry={orders.refetch} />;
  return (
    <>
      <OrdersTable orders={orders.items} isLoading={orders.isLoading} highlight={id} emptyText={`مشتغلش على أي طلب ${phrase}.`} />
      <LoadMore hasMore={orders.hasMore} loading={orders.isLoadingMore} failed={orders.isError} onLoadMore={orders.loadMore} />
    </>
  );
}

/** Owner: everything one team member did — today, this week or this month — and on which orders. */
export default function MemberPage() {
  const { id } = useParams();
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  const range = RANGES.find((item) => item.value === filters.days) ?? RANGES[0];
  const days = Number(range.value);
  const from = cairoStartOfDay(days - 1).toISOString(); // same "today" as the server (Cairo midnight)

  const { data: stats, isLoading, isError, error, refetch } = useGetMemberStatsQuery({ id, days }, LIVE);
  useDocumentTitle(stats ? `شغل ${stats.member.name}` : 'عضو الفريق');

  if (isError && !stats) {
    return (
      <>
        <PageHeader title="عضو الفريق" backTo="/team" backLabel="الفريق والصلاحيات" />
        <ErrorAlert error={error} onRetry={refetch} />
      </>
    );
  }

  const totals = stats?.totals;
  const tabs = [
    { value: 'activity', label: 'العمليات', count: totals?.actions },
    { value: 'orders', label: 'الطلبات اللي اشتغل عليها', count: totals?.orders },
  ];
  const selectedAction = filters.action && ACTIVITY_META[filters.action] ? filters.action : '';

  return (
    <>
      <PageHeader
        title={stats ? `شغل ${stats.member.name}` : 'عضو الفريق'}
        description="كل حاجة عملها: كام عملية، على أنهي طلبات وعملاء، وإمتى بالظبط."
        backTo="/team"
        backLabel="الفريق والصلاحيات"
        actions={
          <FilterTabs items={RANGES} value={range.value} onChange={(value) => setFilters({ days: value, action: '' })} />
        }
      />

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 rounded-3xl" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 rounded-3xl" />
            ))}
          </div>
        </div>
      ) : (
        <>
          <MemberHeader member={stats.member} />

          <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label={`العمليات ${range.phrase}`}
              value={formatNumber(totals.actions)}
              icon={ActivityIcon}
              hint={
                totals.actions === 0
                  ? 'لسه معملش حاجة'
                  : days === 1
                    ? `من ${formatTime(totals.firstActionAt)} لـ ${formatTime(totals.lastActionAt)}`
                    : `آخرها ${formatRelative(totals.lastActionAt)}`
              }
            />
            <StatTile label="طلبات اشتغل عليها" value={formatNumber(totals.orders)} icon={Package} hint="كل طلب بيتحسب مرة واحدة" />
            <StatTile label="عملاء اتعامل معاهم" value={formatNumber(totals.customers)} icon={Users} />
            <StatTile
              label="محادثات دعم"
              value={formatNumber(totals.tickets)}
              icon={MessagesSquare}
              hint={`${formatNumber(stats.byAction[ACTIVITY.TICKET_REPLIED])} رد على العملاء`}
            />
          </div>

          <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-5">
            <Card className="xl:col-span-2">
              <CardHeader icon={ChartColumn} title="عمل إيه بالظبط" description="دوس على أي نوع عشان تشوف العمليات دي بس تحت." />
              <CardBody className="pt-4">
                <ActionBreakdown
                  byAction={stats.byAction}
                  selected={selectedAction}
                  onSelect={(action) => setFilters({ action, tab: 'activity' })}
                />
              </CardBody>
            </Card>
            <Card className="xl:col-span-3">
              <CardHeader
                icon={Clock}
                title={days === 1 ? 'العمليات في كل ساعة النهارده' : `العمليات في كل يوم — ${range.label}`}
                description="عشان تعرف كان شغال إمتى (بتوقيت القاهرة)."
              />
              <CardBody className="pt-4">
                <CountChart
                  series={stats.series}
                  days={days}
                  hourly={days === 1}
                  unit={['عملية', 'عمليات']}
                  caption={days === 1 ? 'عدد العمليات في كل ساعة النهارده' : 'عدد العمليات في كل يوم'}
                />
              </CardBody>
            </Card>
          </div>

          <FilterTabs items={tabs} value={filters.tab} onChange={(tab) => setFilters({ tab })} className="mb-4" />

          {filters.tab === 'orders' ? (
            <Card className="p-2 sm:p-3">
              <MemberOrders id={id} from={from} phrase={range.phrase} />
            </Card>
          ) : (
            <Card>
              <CardBody>
                {selectedAction && (
                  <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                    معروض بس: <b className="text-ink">{ACTIVITY_META[selectedAction].label}</b>
                    <button type="button" onClick={() => setFilters({ action: '' })} className="font-semibold text-blush-700 hover:underline">
                      عرض كل العمليات
                    </button>
                  </p>
                )}
                <MemberActivity id={id} from={from} action={selectedAction} phrase={range.phrase} />
              </CardBody>
            </Card>
          )}
        </>
      )}
    </>
  );
}
