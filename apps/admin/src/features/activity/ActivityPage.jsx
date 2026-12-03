import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { ACTIVITY_GROUPS, ACTIVITY_GROUP_LIST, ROLE_META, formatNumber, formatRelative } from '@3allmoda/shared';
import { Avatar, Card, CardBody, ErrorAlert, FilterTabs, LoadMore, PageHeader, cn, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { useGetActivityListInfiniteQuery } from './activityApi';
import { ActivityList, ActivitySkeleton } from './components/ActivityList';
import { useGetTeamQuery } from '../team/teamApi';
import { MemberSelect } from '../team/components/MemberSelect';
import { useUrlState } from '../../hooks/useUrlState';

const GROUP_TABS = [{ value: '', label: 'الكل' }, ...ACTIVITY_GROUP_LIST.map((group) => ({ value: group, label: ACTIVITY_GROUPS[group] }))];
const DEFAULT_FILTERS = { actor: '', group: '' };
const PAGE_SIZE = 30;

/** Owner: everything the team did — who, what, on which order/customer, and when. */
export default function ActivityPage() {
  useDocumentTitle('سجل العمليات');
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  const { actor, group } = filters;

  const { data: team } = useGetTeamQuery();
  const activity = useInfiniteList(
    useGetActivityListInfiniteQuery(
      { limit: PAGE_SIZE, ...(actor && { actor }), ...(group && { group }) },
      { pollingInterval: 60_000, skipPollingIfUnfocused: true },
    ),
  );
  const member = team?.find((item) => item.id === actor);

  return (
    <>
      <PageHeader title="سجل العمليات" description="كل حاجة بيعملها أي حد في الفريق — مين عملها، على أنهي طلب أو عميل، وإمتى بالظبط." />

      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <FilterTabs items={GROUP_TABS} value={group} onChange={(value) => setFilters({ group: value })} className="min-w-0" />
          <MemberSelect value={actor} onChange={(value) => setFilters({ actor: value })} className="lg:w-64 lg:shrink-0" />
        </div>
      </Card>

      {member && (
        <Link
          to={`/team/${member.id}`}
          className="group mb-5 flex flex-wrap items-center gap-4 rounded-3xl border border-line/80 bg-white p-4 shadow-soft transition hover:border-blush-200"
        >
          <Avatar name={member.name} className="size-12" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">{member.name}</p>
            <p className="text-sm text-ink-muted">{member.roles.map((role) => ROLE_META[role]?.label).join('، ')}</p>
          </div>
          <div className="text-sm text-ink-soft">
            <b className="text-lg text-ink">{formatNumber(member.today?.actions ?? 0)}</b> عملية النهارده ·{' '}
            <b className="text-ink">{formatNumber(member.actionsCount)}</b> من الأول
            {member.lastActionAt && <span className="block text-xs text-ink-muted">آخر عملية {formatRelative(member.lastActionAt)}</span>}
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-blush-700">
            شغله بالتفصيل
            <ChevronLeft className="size-4 transition group-hover:-translate-x-0.5" aria-hidden />
          </span>
        </Link>
      )}

      <Card className={cn('transition-opacity', activity.isRefreshing && 'opacity-80')}>
        <CardBody>
          {activity.isLoading ? (
            <ActivitySkeleton />
          ) : activity.isError && !activity.items ? (
            <ErrorAlert error={activity.error} onRetry={activity.refetch} />
          ) : (
            <>
              <ActivityList
                items={activity.items}
                groupByDay
                emptyText={actor || group ? 'مفيش عمليات بالفلتر ده.' : 'لسه محدش في الفريق عمل أي عملية — أول ما حد يأكد دفع أو يفرز طلب هتلاقيه هنا.'}
              />
              <LoadMore
                hasMore={activity.hasMore}
                loading={activity.isLoadingMore}
                failed={activity.isError}
                onLoadMore={activity.loadMore}
                endText={activity.items?.length > PAGE_SIZE ? 'ده أول شغل اتسجل.' : undefined}
                className="mt-2"
              />
            </>
          )}
        </CardBody>
      </Card>

      {activity.total != null && <p className="mt-3 text-sm text-ink-muted">{formatNumber(activity.total)} عملية</p>}
    </>
  );
}
