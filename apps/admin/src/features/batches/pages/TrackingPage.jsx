import { useState } from 'react';
import { Radar } from 'lucide-react';
import { BATCH_STAGE, BATCH_STAGE_META, DAYS, GSH, PERMISSIONS as P, formatCount } from '@3allmoda/shared';
import { ErrorAlert, FilterTabs, LoadMore, PageHeader, SearchInput, cn, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { useGetBatchesListInfiniteQuery, useGetBatchesSummaryQuery } from '../batchesApi';
import { BatchList } from '../components/BatchList';
import { AddTrackingsDialog, SaudiDialog } from '../components/BatchDialogs';
import { useUrlState } from '../../../hooks/useUrlState';
import { usePermissions } from '../../auth/useAuth';

const DEFAULT_FILTERS = { stage: BATCH_STAGE.ORDERED, q: '' };
const LIVE = { pollingInterval: 60_000, skipPollingIfUnfocused: true };
const STAGES = [
  { value: BATCH_STAGE.ORDERED, label: 'محتاجة تراك' },
  { value: BATCH_STAGE.IN_TRANSIT, label: BATCH_STAGE_META[BATCH_STAGE.IN_TRANSIT].label },
  { value: BATCH_STAGE.IN_SAUDI, label: BATCH_STAGE_META[BATCH_STAGE.IN_SAUDI].label },
  { value: BATCH_STAGE.ARRIVED, label: BATCH_STAGE_META[BATCH_STAGE.ARRIVED].label },
];

/**
 * The tracking desk: each GSH gets its tracking number from the forwarder a few days after the SHEIN order
 * (GSH.trackingDueDays) — the ones still waiting come first, the late ones flagged. A tracked bag is then confirmed
 * in Saudi Arabia, before it comes to our warehouse (each step by whoever has it).
 */
export default function TrackingPage() {
  useDocumentTitle('التراك');
  const { can } = usePermissions();
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  const [tracking, setTracking] = useState(null); // the GSH being tracked
  const [saudi, setSaudi] = useState(null); // the GSH confirmed in Saudi Arabia
  const batches = useInfiniteList(useGetBatchesListInfiniteQuery({ limit: 20, stage: filters.stage, ...(filters.q && { q: filters.q }) }, LIVE));
  const { data: summary } = useGetBatchesSummaryQuery(undefined, LIVE);

  return (
    <>
      <PageHeader
        title="التراك"
        description={`كل GSH بياخد رقم تراك بعد حوالي ${formatCount(GSH.trackingDueDays, DAYS)} من طلبها من شي إن، وبعدها بتوصل السعودية ثم مخازننا — كل خطوة بتتسجل هنا عشان الكل يعرف الباج فين.`}
        actions={<SearchInput defaultValue={filters.q} onSearch={(q) => setFilters({ q })} placeholder="رقم الـ GSH أو التراك" className="w-full sm:w-72" />}
      />

      <FilterTabs
        items={STAGES.map((item) => ({ ...item, count: summary?.counts[item.value] }))}
        value={filters.stage}
        onChange={(stage) => setFilters({ stage })}
        className="mb-4"
      />

      {batches.isError && !batches.items ? (
        <ErrorAlert error={batches.error} onRetry={batches.refetch} />
      ) : (
        <div className={cn('transition-opacity', batches.isRefreshing && 'opacity-70')}>
          <BatchList
            batches={batches.items}
            isLoading={batches.isLoading}
            onTrack={can(P.TRACKING_MANAGE) ? setTracking : undefined}
            onSaudi={can(P.SAUDI_RECEIVE) ? setSaudi : undefined}
            emptyText={
              filters.q
                ? 'مفيش GSH بالرقم ده.'
                : filters.stage === BATCH_STAGE.ORDERED
                  ? 'كل الـ GSH ليها تراك 👌'
                  : 'مفيش GSH هنا.'
            }
          />
          <LoadMore hasMore={batches.hasMore} loading={batches.isLoadingMore} failed={batches.isError} onLoadMore={batches.loadMore} />
        </div>
      )}

      {!can(P.TRACKING_MANAGE) && !can(P.SAUDI_RECEIVE) && (
        <p className="mt-4 flex items-center gap-2 text-sm text-ink-muted">
          <Radar className="size-4" aria-hidden /> التراك ووصول السعودية لأصحابهم في الفريق — إنت تقدر تتابع بس.
        </p>
      )}

      {tracking && <AddTrackingsDialog batch={tracking} onClose={() => setTracking(null)} />}
      {saudi && <SaudiDialog batch={saudi} onClose={() => setSaudi(null)} />}
    </>
  );
}
