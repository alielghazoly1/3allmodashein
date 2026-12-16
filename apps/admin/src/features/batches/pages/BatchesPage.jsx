import { Link } from 'react-router';
import { Lightbulb, Plus } from 'lucide-react';
import { BATCH_STAGE_LIST, BATCH_STAGE_META, GSH_COUNT, PERMISSIONS as P, formatCount } from '@3allmoda/shared';
import { Button, Card, ErrorAlert, FilterTabs, LoadMore, PageHeader, SearchInput, cn, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { useGetBatchesListInfiniteQuery, useGetBatchesSummaryQuery } from '../batchesApi';
import { BatchList } from '../components/BatchList';
import { useUrlState } from '../../../hooks/useUrlState';
import { usePermissions } from '../../auth/useAuth';
import { NEW_GSH_URL } from '../links';

const DEFAULT_FILTERS = { stage: '', q: '' };
const LIVE = { pollingInterval: 60_000, skipPollingIfUnfocused: true };
const PAGE_SIZE = 20;

export default function BatchesPage() {
  useDocumentTitle('GSH');
  const { can } = usePermissions();
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  const batches = useInfiniteList(
    useGetBatchesListInfiniteQuery({ limit: PAGE_SIZE, ...(filters.stage && { stage: filters.stage }), ...(filters.q && { q: filters.q }) }, LIVE),
  );
  const { data: summary } = useGetBatchesSummaryQuery(undefined, LIVE);

  const tabs = [
    { value: '', label: 'الكل', count: summary?.total },
    ...BATCH_STAGE_LIST.map((stage) => ({ value: stage, label: BATCH_STAGE_META[stage].label, count: summary?.counts[stage] })),
  ];

  return (
    <>
      <PageHeader
        title="GSH"
        description="كل أوردر طلبناه من شي إن وفيه كذا طلب للعملاء: رقمه، طلباته، حسابه، بري ولا بحري، والتراك لحد ما الباج توصل المخزن."
        actions={
          <>
            <SearchInput defaultValue={filters.q} onSearch={(q) => setFilters({ q })} placeholder="رقم الـ GSH أو التراك أو رقم طلب" className="w-full sm:w-72" />
            {can(P.BATCHES_MANAGE) && (
              <Button as={Link} to={NEW_GSH_URL} icon={Plus}>
                GSH جديدة
              </Button>
            )}
          </>
        }
      />

      {can(P.BATCHES_MANAGE) && summary?.total === 0 && (
        <p className="mb-4 flex gap-2.5 rounded-2xl bg-fuchsia-50 px-4 py-3 text-sm leading-relaxed text-fuchsia-900 ring-1 ring-fuchsia-200/70">
          <Lightbulb className="mt-0.5 size-[18px] shrink-0 text-fuchsia-600" aria-hidden />
          <span>
            اطلب الأوردرات المدفوعة من شي إن في أوردر واحد، وبعدها دوس <b>«GSH جديدة»</b>: علّم على الطلبات اللي طلبتها وحط رقم أوردر شي إن — الطلبات هتتنقل لـ
            «اتطلب من شي إن» وتتابعها هنا لحد ما توصل.
          </span>
        </p>
      )}

      <FilterTabs items={tabs} value={filters.stage} onChange={(stage) => setFilters({ stage })} className="mb-4" />

      {batches.isError && !batches.items ? (
        <ErrorAlert error={batches.error} onRetry={batches.refetch} />
      ) : (
        <div className={cn('transition-opacity', batches.isRefreshing && 'opacity-70')}>
          <BatchList
            batches={batches.items}
            isLoading={batches.isLoading}
            emptyText={filters.q || filters.stage ? 'مفيش GSH بالفلتر ده.' : 'لسه مفيش GSH — أول ما تطلب أوردرات من شي إن اعملها هنا.'}
          />
          <LoadMore hasMore={batches.hasMore} loading={batches.isLoadingMore} failed={batches.isError} onLoadMore={batches.loadMore} />
        </div>
      )}

      {batches.total != null && batches.total > 0 && (
        <Card as="p" className="mt-3 border-0 bg-transparent px-1 text-sm text-ink-muted shadow-none">
          {formatCount(batches.total, GSH_COUNT)}
        </Card>
      )}
    </>
  );
}
