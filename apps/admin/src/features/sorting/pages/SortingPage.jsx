import { useEffect, useState } from 'react';
import { PackageCheck, ScanLine } from 'lucide-react';
import { Button, EmptyState, ErrorAlert, LoadMore, PageHeader, SearchInput, Skeleton, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { SortDialog } from '../../orders/components/SortDialog';
import { useUrlState } from '../../../hooks/useUrlState';
import { useGetDeskInfiniteQuery, useGetDeskSummaryQuery } from '../sortingApi';
import { useFingerprints } from '../visual/useFingerprints';
import { DeskOrder } from '../components/DeskOrder';
import { FinderResults } from '../components/FinderResults';
import { Gallery } from '../components/Gallery';
import { ModeCards } from '../components/ModeCards';
import { PhotoViewer } from '../components/PhotoViewer';
import { PieceFinder } from '../components/PieceFinder';

const DEFAULTS = { view: 'gallery', q: '' };

/**
 * The sorting desk: «كل الصور» (a gallery of every piece in the warehouse) or «بالأوردر»; «دوّر على القطعة» reads a
 * barcode or finds the customer's photo of the piece in hand. A photo tells whose piece it is and is marked «لقيتها»;
 * the last one of an order offers «تم الفرز» (a photo for the customer is optional).
 */
export default function SortingPage() {
  useDocumentTitle('الفرز');
  const [filters, setFilters] = useUrlState(DEFAULTS);
  const desk = useInfiniteList(useGetDeskInfiniteQuery({ ...(filters.q && { q: filters.q }) }));
  const { data: summary } = useGetDeskSummaryQuery(undefined, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const prints = useFingerprints();
  const [finder, setFinder] = useState(null); // { code? } — the camera is open
  const [result, setResult] = useState(null);
  const [viewer, setViewer] = useState(null); // { entries, index, code }
  const [complete, setComplete] = useState(null); // the order whose last piece was just found
  const view = filters.view === 'orders' ? 'orders' : 'gallery';

  // the photo of the piece lives in memory until the next search
  const preview = result?.preview;
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const open = (entries, index) => setViewer({ entries, index, code: result?.code });
  const unknown = result?.kind === 'code' && !result.orders.length && !result.similar.length;

  return (
    <>
      <PageHeader
        title="الفرز"
        description="صور كل القطع اللي في المخزن — دوس على الصورة تعرف بتاعة مين، وعلّم إنك لقيتها."
        actions={
          <>
            <SearchInput key={view} defaultValue={filters.q} onSearch={(q) => setFilters({ q })} placeholder="اسم العميل، رقم الطلب، GSH أو كلمة" className="min-w-0 flex-1 sm:w-72 sm:flex-none" />
            <Button icon={ScanLine} onClick={() => setFinder({})}>
              دوّر على القطعة
            </Button>
          </>
        }
      />

      {result ? (
        <FinderResults result={result} onOpen={open} onAgain={() => setFinder(unknown ? { code: result.code } : {})} onClose={() => setResult(null)} />
      ) : (
        <div className="space-y-4">
          <ModeCards summary={summary} current={view} />
          {prints?.left > 0 && (
            <p className="text-center text-xs font-semibold text-ink-muted" role="status">
              بنجهّز الصور للبحث بالصورة: {prints.total - prints.left} من {prints.total}
            </p>
          )}
          {view === 'gallery' ? (
            <Gallery desk={desk} summary={filters.q ? undefined : summary} onOpen={open} />
          ) : desk.isError && !desk.items ? (
            <ErrorAlert error={desk.error} onRetry={desk.refetch} />
          ) : !desk.items ? (
            <div className="grid gap-4 xl:grid-cols-2" aria-busy>
              <Skeleton className="h-80 rounded-3xl" />
              <Skeleton className="h-80 rounded-3xl" />
            </div>
          ) : desk.items.length === 0 ? (
            <EmptyState icon={PackageCheck} title={filters.q ? 'مفيش نتايج' : 'مفيش حاجة في انتظار الفرز 👌'} />
          ) : (
            <>
              <ul className="grid items-start gap-4 xl:grid-cols-2">
                {desk.items.map((order) => (
                  <DeskOrder key={order.id} order={order} />
                ))}
              </ul>
              <LoadMore hasMore={desk.hasMore} loading={desk.isLoadingMore} failed={desk.isError} onLoadMore={desk.loadMore} />
            </>
          )}
        </div>
      )}

      {finder && (
        <PieceFinder
          code={finder.code}
          onClose={() => setFinder(null)}
          onResult={(found) => {
            setFinder(null);
            setResult(found);
          }}
        />
      )}
      {viewer && (
        <PhotoViewer
          {...viewer}
          onClose={() => setViewer(null)}
          onComplete={(order) => {
            setViewer(null);
            setComplete(order);
          }}
        />
      )}
      {complete && <SortDialog order={complete} open onClose={() => setComplete(null)} />}
    </>
  );
}
