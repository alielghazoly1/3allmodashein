import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@3allmoda/ui';

/**
 * Stat tile: label · value · optional hint. Becomes a link when `to` is given.
 * Values use proportional figures (no tabular-nums) as recommended for standalone numbers.
 */
export function StatTile({ label, value, hint, icon: Icon, to, className }) {
  const Tag = to ? Link : 'div';
  return (
    <Tag
      to={to}
      className={cn(
        'group flex flex-col rounded-3xl border border-line/80 bg-white p-5 shadow-soft transition',
        to && 'hover:-translate-y-0.5 hover:border-blush-200 hover:shadow-lift',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-ink-soft">{label}</p>
        {Icon && (
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blush-50 text-blush-600 ring-1 ring-blush-100">
            <Icon className="size-[18px]" aria-hidden />
          </span>
        )}
      </div>
      <p className="mt-3 text-[28px] leading-none font-bold text-ink">{value}</p>
      {(hint || to) && (
        <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs text-ink-muted">
          <span>{hint}</span>
          {to && <ChevronLeft className="size-4 text-blush-600 transition group-hover:-translate-x-0.5" aria-hidden />}
        </div>
      )}
    </Tag>
  );
}
