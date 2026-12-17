import { PackageX } from 'lucide-react';
import { cn } from '@3allmoda/ui';

/** «نواقص (2)» on an order row: shortages still open (none: nothing shown). */
export function ShortageChip({ count, className }) {
  if (!count) return null;
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700 ring-1 ring-rose-200', className)}
      title="فيه نواقص لسه متحلتش"
    >
      <PackageX className="size-3" aria-hidden /> نواقص ({count})
    </span>
  );
}
