import { Link } from 'react-router';
import { ChevronLeft, Package, PlaneLanding, Radar, Rows3, UserRound } from 'lucide-react';
import { ORDERS, PIECES, formatCount, formatDateTime, formatMoney, formatRelative } from '@3allmoda/shared';
import { Button, CopyButton, Skeleton, cn } from '@3allmoda/ui';
import { BatchStageBadge, MoreNumbers, ShippingMethodBadge, TrackingDueBadge } from './BatchBadges';

function LoadingRows() {
  return (
    <div className="space-y-2.5">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-28 w-full rounded-3xl" />
      ))}
    </div>
  );
}

/** Paid / still to pay — only for the people who can see a GSH's money. */
function Amounts({ amounts }) {
  if (!amounts || (amounts.paid == null && amounts.remaining == null)) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {amounts.paid != null && (
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-800 ring-1 ring-emerald-200">المدفوع {formatMoney(amounts.paid)}</span>
      )}
      {amounts.remaining != null && (
        <span className={cn('rounded-full px-2 py-0.5 font-bold ring-1', amounts.remaining > 0 ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-cream-100 text-ink-soft ring-line')}>
          الباقي {formatMoney(amounts.remaining)}
        </span>
      )}
    </p>
  );
}

/**
 * GSH rows as cards (phones and laptops alike — a GSH has more to say than a table row).
 *   onTrack(batch) — the tracking page: a button to add / correct the tracking number (before Saudi Arabia)
 *   onSaudi(batch) — a button to confirm a tracked bag reached Saudi Arabia
 */
export function BatchList({ batches, isLoading, emptyText = 'لسه مفيش GSH.', onTrack, onSaudi }) {
  if (isLoading) return <LoadingRows />;
  if (!batches?.length) return <p className="px-4 py-12 text-center text-sm text-ink-muted">{emptyText}</p>;

  return (
    <ul className="space-y-2.5">
      {batches.map((batch) => (
        <li key={batch.id} className="group relative rounded-3xl border border-line/80 bg-white p-4 transition hover:border-blush-200 hover:shadow-soft sm:p-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Link to={`/gsh/${batch.id}`} className="min-w-0 after:absolute after:inset-0 after:rounded-3xl" aria-label={`GSH ${batch.number}`}>
              <bdi dir="ltr" className="block truncate font-mono text-[17px] font-extrabold tracking-wide text-ink">
                {batch.number}
              </bdi>
            </Link>
            <CopyButton value={batch.number} label="نسخ رقم الـ GSH" className="relative z-10" />
            <MoreNumbers numbers={batch.numbers} className="relative z-10" />
            <ShippingMethodBadge method={batch.shippingMethod} />
            <BatchStageBadge stage={batch.stage} />
            <TrackingDueBadge batch={batch} />
            <ChevronLeft className="ms-auto hidden size-5 text-ink-muted transition group-hover:-translate-x-0.5 group-hover:text-blush-600 sm:block" aria-hidden />
          </div>

          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-soft">
            <span className="inline-flex items-center gap-1.5">
              <Rows3 className="size-4 text-ink-muted" aria-hidden />
              {formatCount(batch.ordersCount, ORDERS)}
            </span>
            {batch.pieces != null && (
              <span className="inline-flex items-center gap-1.5">
                <Package className="size-4 text-ink-muted" aria-hidden />
                {formatCount(batch.pieces, PIECES)}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5" title={formatDateTime(batch.createdAt)}>
              <UserRound className="size-4 text-ink-muted" aria-hidden />
              {batch.createdBy?.name ?? 'عضو اتمسح'} · {formatRelative(batch.createdAt)}
            </span>
          </p>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 space-y-1.5">
              {batch.tracking ? (
                <p className="relative z-10 flex min-w-0 items-center gap-1.5 text-sm">
                  <Radar className="size-4 shrink-0 text-sky-600" aria-hidden />
                  <span className="text-ink-muted">التراك:</span>
                  <bdi dir="ltr" className="truncate font-mono font-bold">
                    {batch.tracking.number}
                  </bdi>
                  <CopyButton value={batch.tracking.number} label="نسخ رقم التراك" />
                </p>
              ) : (
                batch.stage !== 'arrived' && <p className="text-sm text-ink-muted">لسه مالهاش رقم تراك</p>
              )}
              <Amounts amounts={batch.amounts} />
              {batch.note && <p className="line-clamp-1 text-xs text-ink-muted wrap-anywhere">{batch.note}</p>}
            </div>
            <div className="relative z-10 flex flex-wrap gap-2">
              {onTrack && ['ordered', 'in_transit'].includes(batch.stage) && (
                <Button size="sm" variant={batch.tracking ? 'secondary' : 'dark'} icon={Radar} onClick={() => onTrack(batch)}>
                  {batch.tracking ? 'تعديل التراك' : 'إضافة تراك'}
                </Button>
              )}
              {onSaudi && batch.stage === 'in_transit' && (
                <Button size="sm" icon={PlaneLanding} onClick={() => onSaudi(batch)}>
                  وصلت السعودية
                </Button>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
