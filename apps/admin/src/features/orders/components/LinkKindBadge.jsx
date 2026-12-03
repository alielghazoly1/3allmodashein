import { cn } from '@3allmoda/ui';

const KINDS = {
  product: { label: 'منتج', className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  bag: { label: 'باج', className: 'bg-violet-50 text-violet-700 ring-violet-600/20' },
  link: { label: 'لينك مشاركة', className: 'bg-amber-50 text-amber-800 ring-amber-600/20' },
  split: { label: 'اتقسم', className: 'bg-violet-600 text-white ring-violet-600' },
};

/** What a link looks like it points to: a product page, a bag, or a share link (open it to know). */
export function LinkKindBadge({ kind, label, className }) {
  const meta = KINDS[kind] ?? KINDS.link;
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ring-1 ring-inset', meta.className, className)}>
      {label ?? meta.label}
    </span>
  );
}
