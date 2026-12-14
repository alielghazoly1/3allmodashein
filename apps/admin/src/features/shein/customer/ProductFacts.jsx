import { Fragment } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * «تفاصيل المنتج» — what SHEIN says about it (material, fit, care…), folded so the page stays short on a phone.
 *   <ProductFacts details={product.details} />
 */
export function ProductFacts({ details }) {
  if (!details?.length) return null;
  return (
    <details className="group rounded-2xl bg-cream-50 ring-1 ring-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3.5 text-sm font-bold text-ink select-none [&::-webkit-details-marker]:hidden">
        تفاصيل المنتج
        <ChevronDown className="size-4 text-ink-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2.5 border-t border-line px-4 py-3.5 text-[13px] leading-relaxed">
        {details.map((entry, index) => (
          <Fragment key={`${entry.name}-${index}`}>
            <dt className="text-ink-muted">{entry.name}</dt>
            <dd className="font-semibold text-ink">{entry.value}</dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
}
