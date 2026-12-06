import { Link } from 'react-router';
import { AlarmClock, Anchor, Boxes, Truck } from 'lucide-react';
import { BATCH_STAGE_META, SHIPPING_METHODS, formatWaited, trackingDue } from '@3allmoda/shared';
import { CopyButton, TONES, cn, useNow } from '@3allmoda/ui';

/** «مستنية تراك» / «في الطريق» / «وصلت المخزن» */
export function BatchStageBadge({ stage, className }) {
  const meta = BATCH_STAGE_META[stage];
  if (!meta) return null;
  const tone = TONES[meta.tone] ?? TONES.gray;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap ring-1 ring-inset', tone.soft, className)}>
      <span className={cn('size-1.5 rounded-full', tone.dot)} aria-hidden />
      {meta.label}
    </span>
  );
}

const METHOD_ICONS = { land: Truck, sea: Anchor };

/** بري / بحري — or «نوع الشحن مش متحدد» */
export function ShippingMethodBadge({ method, className }) {
  const meta = SHIPPING_METHODS[method];
  const Icon = METHOD_ICONS[method];
  if (!meta) {
    return <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-[13px] font-semibold text-ink-muted ring-1 ring-line ring-inset', className)}>نوع الشحن مش متحدد</span>;
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-bold whitespace-nowrap ring-1 ring-inset',
        method === 'sea' ? 'bg-cyan-50 text-cyan-800 ring-cyan-600/20' : 'bg-orange-50 text-orange-800 ring-orange-600/20',
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {meta.label}
    </span>
  );
}

/** The GSH number (the SHEIN order number) — left to right, with a copy button. */
export function GshNumber({ number, copy = true, className }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1', className)}>
      <bdi dir="ltr" className="truncate font-mono font-bold tracking-wide" title={number}>
        {number}
      </bdi>
      {copy && <CopyButton value={number} label="نسخ رقم الـ GSH" />}
    </span>
  );
}

/** A small link to the GSH of an order: «GSH5Y8K…ABC». */
export function GshChip({ batch, className }) {
  if (!batch?.id) return null;
  return (
    <Link
      to={`/gsh/${batch.id}`}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full bg-fuchsia-50 px-2 py-0.5 text-[11px] font-bold text-fuchsia-800 ring-1 ring-fuchsia-200 transition hover:bg-fuchsia-100',
        className,
      )}
      title={`GSH ${batch.number ?? ''}`}
    >
      <Boxes className="size-3 shrink-0" aria-hidden />
      <bdi dir="ltr" className="truncate font-mono">
        {batch.number ?? 'GSH'}
      </bdi>
    </Link>
  );
}

/** «مستنية تراك من 4 أيام» — a GSH that should have its tracking number by now (shared GSH.trackingDueDays). */
export function TrackingDueBadge({ batch, className }) {
  const now = useNow();
  const { due, ageMs } = trackingDue(batch, now);
  if (!due) return null;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200', className)}>
      <AlarmClock className="size-3 shrink-0" aria-hidden />
      المفروض يكون ليها تراك · بقالها {formatWaited(ageMs)}
    </span>
  );
}
