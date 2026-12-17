import { formatMoney } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';

/**
 * The money of a shipment: the order's total, the deposit that was paid, and what the courier collects at the door.
 *   collect — { total, paid, remaining } (the server's; `total` null: the order was never priced)
 */
export function CollectBox({ collect, className }) {
  if (!collect) return null;
  const { total, paid, remaining } = collect;
  const priced = total != null;
  return (
    <dl className={cn('grid grid-cols-3 overflow-hidden rounded-2xl text-center ring-1 ring-line', className)}>
      <div className="bg-cream-50 px-2 py-2.5">
        <dt className="text-[11px] font-semibold text-ink-muted">إجمالي الأوردر</dt>
        <dd className="text-sm font-bold tabular-nums">{priced ? formatMoney(total) : '—'}</dd>
      </div>
      <div className="bg-cream-50 px-2 py-2.5">
        <dt className="text-[11px] font-semibold text-ink-muted">الديبوزيت المدفوع</dt>
        <dd className="text-sm font-bold tabular-nums">{formatMoney(paid)}</dd>
      </div>
      <div className={cn('px-2 py-2.5', !priced ? 'bg-amber-50 text-amber-900' : remaining > 0 ? 'bg-blush-600 text-white' : 'bg-emerald-50 text-emerald-800')}>
        <dt className="text-[11px] font-semibold opacity-80">الباقي عند التسليم</dt>
        <dd className="text-sm font-extrabold tabular-nums">{!priced ? 'السعر مش متسجل' : remaining > 0 ? formatMoney(remaining) : 'مدفوع بالكامل'}</dd>
      </div>
    </dl>
  );
}
