import { CheckCheck } from 'lucide-react';
import { cn } from '@3allmoda/ui';

/** «3 من 5» with a bar: how many of the order's photos were found. */
export function Progress({ found, total, className }) {
  if (!total) return null;
  const done = found === total;
  return (
    <div className={cn('flex items-center gap-2', className)} role="progressbar" aria-valuenow={found} aria-valuemin={0} aria-valuemax={total} aria-label="القطع اللي اتلقت">
      <span className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-ink/10">
        <span className={cn('block h-full rounded-full transition-[width]', done ? 'bg-emerald-500' : 'bg-blush-500')} style={{ width: `${(found / total) * 100}%` }} />
      </span>
      <span className={cn('inline-flex items-center gap-1 text-xs font-extrabold tabular-nums', done ? 'text-emerald-600' : 'text-current')}>
        {done && <CheckCheck className="size-4" aria-hidden />} {found} من {total}
      </span>
    </div>
  );
}
