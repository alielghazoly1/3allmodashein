import { formatNumber } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';
import { shownPrice } from '../pricing';

const LOW_STOCK = 5;

/**
 * The sizes of a product as buttons: sold-out sizes crossed out (can't be picked), "باقي 3" when few are left, and
 * each size's price under it as soon as one size costs something else than the product.
 *   <SizePicker sizes={product.sizes} value={sizeKey} onChange={setSizeKey} basePrice={product.price.sale} rate={rate} />
 */
export function SizePicker({ sizes, value, onChange, basePrice, rate, label = 'المقاس', invalid = false }) {
  if (!sizes.length) {
    return <p className="rounded-2xl bg-cream-50 px-4 py-3 text-sm text-ink-soft ring-1 ring-line">المنتج ده مقاس واحد — مفيش مقاسات تختار منها.</p>;
  }
  const pricesDiffer = sizes.some((size) => size.inStock && size.price != null && size.price !== basePrice);

  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {sizes.map((size) => {
        const selected = size.key === value;
        const low = size.inStock && size.stock != null && size.stock <= LOW_STOCK;
        const ownPrice = pricesDiffer && size.price != null;
        return (
          <button
            key={size.key}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={!size.inStock}
            onClick={() => onChange(size.key)}
            title={size.inStock ? (low ? `باقي ${formatNumber(size.stock)} بس` : undefined) : 'خلصان في شي إن'}
            className={cn(
              'relative flex min-w-14 flex-col items-center justify-center rounded-2xl border px-3.5 py-2 text-sm font-bold transition',
              'focus-visible:ring-4 focus-visible:ring-blush-100 focus-visible:outline-none',
              selected
                ? 'border-ink bg-ink text-cream-50 shadow-soft'
                : size.inStock
                  ? cn('bg-white text-ink hover:border-blush-300 hover:bg-blush-50/60', invalid ? 'border-rose-300' : 'border-line')
                  : 'cursor-not-allowed border-dashed border-line bg-cream-100 text-ink-muted line-through decoration-ink-muted/60',
            )}
          >
            <bdi dir="ltr">{size.label}</bdi>
            {ownPrice && size.inStock && (
              <span className={cn('mt-0.5 text-[11px] font-semibold tabular-nums', selected ? 'text-cream-50/75' : 'text-ink-muted')}>
                {shownPrice(size.price, rate)}
              </span>
            )}
            {low && (
              <span className={cn('mt-0.5 text-[10px] font-semibold', selected ? 'text-gold-200' : 'text-amber-700')}>باقي {formatNumber(size.stock)}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
