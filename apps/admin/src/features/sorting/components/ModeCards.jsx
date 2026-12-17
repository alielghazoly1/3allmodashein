import { Link } from 'react-router';
import { Images, PackageSearch } from 'lucide-react';
import { ORDERS, PHOTOS, formatCount } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';

/** «في انتظار الفرز» — the two ways to sort: everything as a gallery, or order by order. */
export function ModeCards({ summary, current, className }) {
  const modes = [
    { value: 'gallery', to: '/sorting', icon: Images, title: 'كل الصور', text: summary ? `${formatCount(summary.photos - summary.found, PHOTOS)} لسه في المخزن` : 'معرض لكل اللي في المخزن' },
    { value: 'orders', to: '/sorting?view=orders', icon: PackageSearch, title: 'بالأوردر', text: summary ? `${formatCount(summary.orders, ORDERS)} في انتظار الفرز` : 'صور كل أوردر لوحده' },
  ];
  return (
    <nav className={cn('grid grid-cols-2 gap-3', className)} aria-label="طريقة الفرز">
      {modes.map(({ value, to, icon: Icon, title, text }) => {
        const active = value === current;
        return (
          <Link
            key={value}
            to={to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-3xl p-3.5 ring-1 transition sm:p-4',
              active ? 'bg-ink text-cream-50 ring-ink' : 'bg-white text-ink ring-line hover:ring-blush-300',
            )}
          >
            <span className={cn('grid size-11 shrink-0 place-items-center rounded-2xl', active ? 'bg-white/15' : 'bg-blush-50 text-blush-700')}>
              <Icon className="size-6" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-extrabold">{title}</span>
              <span className={cn('block text-xs leading-snug', active ? 'text-cream-50/70' : 'text-ink-muted')}>{text}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
