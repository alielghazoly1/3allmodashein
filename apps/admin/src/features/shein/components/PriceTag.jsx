import { formatMoney, formatSar, sarToEgp } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';

const SIZES = {
  lg: { main: 'text-3xl', sub: 'text-sm' },
  md: { main: 'text-lg', sub: 'text-xs' },
  sm: { main: 'text-base', sub: 'text-[11px]' },
};

/**
 * A SHEIN price as the team reads it: pounds first (at the owner's rate), the riyals SHEIN shows under it,
 * the price before the discount crossed out. Without a rate: the riyals alone. `from`: the cheapest of several
 * (sizes priced differently, none picked yet) — «يبدأ من».
 *   <PriceTag sar={99.5} retailSar={120} discountPercent={17} rate={13.25} size="lg" />
 */
export function PriceTag({ sar, retailSar, discountPercent, rate, from = false, size = 'md', className }) {
  const egp = sarToEgp(sar, rate);
  const style = SIZES[size];

  if (sar == null) return <p className={cn('font-semibold text-ink-muted', style.sub, className)}>السعر مش ظاهر في شي إن</p>;

  return (
    <div className={cn('min-w-0', className)}>
      <p className={cn('leading-tight font-extrabold text-ink tabular-nums', style.main)}>
        {from && <span className={cn('me-1.5 font-bold text-ink-muted', style.sub)}>يبدأ من</span>}
        {egp != null ? formatMoney(egp) : formatSar(sar)}
      </p>
      <p className={cn('mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-ink-muted tabular-nums', style.sub)}>
        {egp != null && <span className="font-semibold">{formatSar(sar)}</span>}
        {retailSar != null && (
          <s className="opacity-80" title="السعر قبل الخصم">
            {egp != null ? formatMoney(sarToEgp(retailSar, rate)) : formatSar(retailSar)}
          </s>
        )}
        {discountPercent != null && (
          <bdi dir="ltr" className="rounded-md bg-blush-50 px-1.5 py-px font-bold text-blush-700 ring-1 ring-blush-100">
            -{discountPercent}%
          </bdi>
        )}
      </p>
    </div>
  );
}
