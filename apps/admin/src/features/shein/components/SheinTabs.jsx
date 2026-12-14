import { NavLink } from 'react-router';
import { Calculator, Smartphone } from 'lucide-react';
import { cn } from '@3allmoda/ui';

const TABS = [
  { to: '/shein', label: 'تسعير للفريق', icon: Calculator, end: true },
  { to: '/shein/customer', label: 'زي العميل', icon: Smartphone },
];

/** The two SHEIN pages: the team's pricing, and the customers' tool as they'll see it. */
export function SheinTabs({ className }) {
  return (
    <nav aria-label="أدوات شي إن" className={cn('no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1', className)}>
      {TABS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              'inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition',
              isActive ? 'border-ink bg-ink text-cream-50 shadow-sm' : 'border-line bg-white text-ink-soft hover:border-blush-300 hover:text-ink',
            )
          }
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
