import { Clock, PlugZap, RefreshCw, ScanSearch } from 'lucide-react';
import { PERMISSIONS as P, formatRelative } from '@3allmoda/shared';
import { Alert, Button, Card, EmptyState, ErrorAlert, PageHeader, Skeleton, cn, useDocumentTitle } from '@3allmoda/ui';
import { usePermissions } from '../auth/useAuth';
import { useGetSheinStatusQuery } from './sheinApi';
import { useLinkParam } from './hooks/useLinkParam';
import { useSheinReading } from './hooks/useSheinReading';
import { LookupForm } from './components/LookupForm';
import { SheinTabs } from './components/SheinTabs';
import { RateCard } from './components/RateCard';
import { ApiKeyCard } from './components/ApiKeyCard';
import { ProductResult } from './components/ProductResult';
import { BagResult } from './components/BagResult';
import { ReadingProgress } from './components/ReadingProgress';
import { ReadingError } from './components/ReadingError';

/** While SHEIN is read: how far it is, over the shape of what is coming. */
function ReadingCard({ kind, startedAt }) {
  return (
    <Card className="space-y-6 p-5 sm:p-6" aria-busy>
      <ReadingProgress kind={kind} startedAt={startedAt} />
      {kind === 'bag' ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex gap-4">
              <Skeleton className="size-20 shrink-0 rounded-2xl" />
              <div className="flex-1 space-y-2.5">
                <Skeleton className="h-4 w-4/5 rounded-lg" />
                <Skeleton className="h-4 w-1/3 rounded-lg" />
                <Skeleton className="h-6 w-28 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Skeleton className="aspect-[3/4] w-full rounded-3xl" />
          <div className="space-y-4">
            <Skeleton className="h-4 w-1/3 rounded-lg" />
            <Skeleton className="h-6 w-5/6 rounded-lg" />
            <Skeleton className="h-9 w-40 rounded-xl" />
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-11 w-14 rounded-2xl" />
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

/** When the answer was read, whether it cost nothing (kept from a few minutes ago), and reading SHEIN again. */
function ResultMeta({ result, onRefresh, busy }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
      <p className="inline-flex flex-wrap items-center gap-1.5 text-xs font-semibold text-ink-muted">
        <Clock className="size-3.5" aria-hidden />
        اتقرا من شي إن {formatRelative(result.fetchedAt)}
        {result.cached && <span className="rounded-md bg-emerald-50 px-1.5 py-px text-emerald-700 ring-1 ring-emerald-100">محفوظ من قبل — ببلاش</span>}
      </p>
      <Button
        size="sm"
        variant="ghost"
        icon={RefreshCw}
        onClick={onRefresh}
        loading={busy}
        disabled={busy}
        title="بيقرا الأسعار والمقاسات من شي إن تاني (بيصرف طلب من رصيد الشهر)"
      >
        تحديث من شي إن
      </Button>
    </div>
  );
}

/**
 * «تسعير شي إن» (team, while we try it before the customers' site): paste a SHEIN link from the Saudi store → the
 * product with its colours and sizes, or the whole shared bag — priced in pounds at the owner's riyal rate, with a
 * summary ready to send to the customer. Everything of the feature lives in features/shein.
 */
export default function SheinPage() {
  useDocumentTitle('تسعير شي إن');
  const { can } = usePermissions();
  const status = useGetSheinStatusQuery();
  const [link, setLink] = useLinkParam();
  const reading = useSheinReading(link ? { link } : null);

  const connected = status.data?.connected;
  const rate = status.data?.rate ?? null;
  const { state, result } = reading;
  const updating = state === 'starting' || state === 'pending';

  const read = (next) => {
    if (next !== link) return setLink(next);
    if (state === 'failed') reading.retry(); // the same link again: read it again only if it failed
  };

  return (
    <>
      <PageHeader title="تسعير شي إن" description="الصق لينك منتج أو سلة من شي إن السعودية — تظهر المنتجات بمقاساتها، وسعرها بالريال وبالمصري." />
      <SheinTabs />

      {connected === false && (
        <Alert tone="warning" icon={PlugZap} title="خدمة قراءة لينكات شي إن لسه مش متوصلة" className="mb-5">
          {can(P.SETTINGS_MANAGE)
            ? 'حط مفتاح Crawlora (القراية السريعة) أو omkar في الكروت اللي على الجنب.'
            : 'المالك لازم يحط مفتاح الخدمة الأول.'}
        </Alert>
      )}
      {status.isError && <ErrorAlert error={status.error} onRetry={status.refetch} className="mb-5" />}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <LookupForm key={link ?? ''} defaultLink={link ?? ''} onLookup={read} loading={state === 'starting'} disabled={connected === false} />

          {!link ? (
            <Card>
              <EmptyState
                icon={ScanSearch}
                title="الصق لينك من شي إن السعودية"
                description="منتج: هتختار اللون والمقاس والكمية. سلة: هتظهر كل المنتجات اللي العميل اختارها. والسعر بيتحسب بالمصري على سعر الريال اللي على الجنب."
              />
            </Card>
          ) : !result ? (
            state === 'failed' ? <ReadingError error={reading.error} onRetry={reading.retry} /> : <ReadingCard kind={reading.kind} startedAt={reading.startedAt} />
          ) : (
            <>
              {/* an answer is on screen: SHEIN read again on top of it, or why that failed */}
              {updating && (
                <Card className="p-4">
                  <ReadingProgress kind={result.kind} startedAt={reading.startedAt} title="بنحدّث من شي إن" compact />
                </Card>
              )}
              {state === 'failed' && <ReadingError error={reading.error} onRetry={reading.retry} />}
              <ResultMeta result={result} onRefresh={reading.refresh} busy={updating || reading.refreshing} />
              <div className={cn('transition-opacity', updating && 'pointer-events-none opacity-60')}>
                {result.kind === 'product' ? (
                  <ProductResult key={`${result.product.goodsId}-${result.fetchedAt}`} product={result.product} rate={rate} />
                ) : (
                  <BagResult key={result.fetchedAt} bag={result.bag} rate={rate} />
                )}
              </div>
            </>
          )}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          {status.isLoading ? (
            <Skeleton className="h-52 rounded-3xl" />
          ) : (
            status.data && (
              <>
                <RateCard rate={rate} quota={status.data.quota} canEdit={can(P.SETTINGS_MANAGE)} />
                {can(P.SETTINGS_MANAGE) && (
                  <>
                    <ApiKeyCard provider="crawlora" keyInfo={status.data.keys?.crawlora} />
                    <ApiKeyCard provider="omkar" keyInfo={status.data.keys?.omkar} />
                  </>
                )}
              </>
            )
          )}
        </aside>
      </div>
    </>
  );
}
