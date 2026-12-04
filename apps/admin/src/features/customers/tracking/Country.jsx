import { Globe } from 'lucide-react';
import { countryName } from '@3allmoda/shared';
import { EgyptFlag, cn } from '@3allmoda/ui';

/** Where a customer is: their country only, never the city («مصر» with its flag). */
export function Country({ code, unknown = 'مش معروف', className }) {
  if (!code) return <span className={cn('text-ink-muted', className)}>{unknown}</span>;
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      {code === 'EG' ? (
        <EgyptFlag className="h-3 w-[18px] shrink-0 rounded-[2px] ring-1 ring-black/10" />
      ) : (
        <Globe className="size-3.5 shrink-0 text-ink-muted" aria-hidden />
      )}
      <bdi>{countryName(code)}</bdi>
    </span>
  );
}
