import { createContext, use } from 'react';
import { BadgeCheck, Calculator, CircleX, Hourglass, House, PackageCheck, ShoppingBag, Truck, Warehouse } from 'lucide-react';
import { ORDER_FLOW, ORDER_STATUS, STATUS_META, statusLabel } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';

/**
 * Who reads the status names: 'customer' (the default) or 'team'. The dashboard sets it once at its root
 * (`<StatusAudience value="team">`), so «تم التحقق من الدفع» reads «في انتظار التسعير» everywhere in it.
 */
export const StatusAudience = createContext('customer');

/** The name of a status for whoever is reading (see StatusAudience). */
export function useStatusLabel(status) {
  return statusLabel(status, { team: use(StatusAudience) === 'team' });
}

/** Every color class is written in full so Tailwind can find it. */
export const TONES = {
  amber: { soft: 'bg-amber-50 text-amber-800 ring-amber-600/20', dot: 'bg-amber-500', tile: 'bg-amber-100 text-amber-700' },
  teal: { soft: 'bg-teal-50 text-teal-800 ring-teal-600/20', dot: 'bg-teal-500', tile: 'bg-teal-100 text-teal-700' },
  indigo: { soft: 'bg-indigo-50 text-indigo-800 ring-indigo-600/20', dot: 'bg-indigo-500', tile: 'bg-indigo-100 text-indigo-700' },
  violet: { soft: 'bg-violet-50 text-violet-800 ring-violet-600/20', dot: 'bg-violet-500', tile: 'bg-violet-100 text-violet-700' },
  fuchsia: { soft: 'bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-600/20', dot: 'bg-fuchsia-500', tile: 'bg-fuchsia-100 text-fuchsia-700' },
  sky: { soft: 'bg-sky-50 text-sky-800 ring-sky-600/20', dot: 'bg-sky-500', tile: 'bg-sky-100 text-sky-700' },
  emerald: { soft: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20', dot: 'bg-emerald-500', tile: 'bg-emerald-100 text-emerald-700' },
  rose: { soft: 'bg-rose-50 text-rose-800 ring-rose-600/20', dot: 'bg-rose-500', tile: 'bg-rose-100 text-rose-700' },
  gray: { soft: 'bg-stone-100 text-stone-700 ring-stone-500/20', dot: 'bg-stone-400', tile: 'bg-stone-100 text-stone-600' },
};

export const STATUS_ICONS = {
  [ORDER_STATUS.PENDING]: Hourglass,
  [ORDER_STATUS.PAYMENT_VERIFIED]: BadgeCheck,
  [ORDER_STATUS.PRICED]: Calculator,
  [ORDER_STATUS.ORDERED]: ShoppingBag,
  [ORDER_STATUS.IN_WAREHOUSE]: Warehouse,
  [ORDER_STATUS.SORTED]: PackageCheck,
  [ORDER_STATUS.SHIPPING]: Truck,
  [ORDER_STATUS.DELIVERED]: House,
  [ORDER_STATUS.REJECTED]: CircleX,
};

export const statusTone = (status) => TONES[STATUS_META[status]?.tone] ?? TONES.gray;

export function StatusBadge({ status, size = 'md', className }) {
  const tone = statusTone(status);
  const label = useStatusLabel(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap ring-1 ring-inset',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-[13px]',
        tone.soft,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', tone.dot)} aria-hidden />
      {label}
    </span>
  );
}

/** Rounded tile with the status icon in its color. */
export function StatusIcon({ status, className, iconClassName }) {
  const Icon = STATUS_ICONS[status] ?? Hourglass;
  return (
    <span className={cn('grid size-12 shrink-0 place-items-center rounded-2xl', statusTone(status).tile, className)}>
      <Icon className={cn('size-6', iconClassName)} aria-hidden />
    </span>
  );
}

/**
 * Compact segmented progress bar for order cards and table rows.
 *   flow — the team's steps (ORDER_FLOW) or the customer's (CUSTOMER_FLOW, without the GSH step)
 */
export function OrderProgress({ status, flow = ORDER_FLOW, className }) {
  const label = useStatusLabel(status);
  if (status === ORDER_STATUS.REJECTED) {
    return (
      <div className={cn('flex gap-1.5', className)} aria-label="مرفوض">
        <span className="h-1.5 flex-1 rounded-full bg-rose-500" />
        {flow.slice(1).map((step) => (
          <span key={step} className="h-1.5 flex-1 rounded-full bg-rose-100" />
        ))}
      </div>
    );
  }

  const current = flow.indexOf(status);
  return (
    <div
      className={cn('flex gap-1.5', className)}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={flow.length}
      aria-valuenow={current + 1}
      aria-label={label}
    >
      {flow.map((step, i) => (
        <span
          key={step}
          className={cn(
            'h-1.5 flex-1 rounded-full transition-colors duration-500',
            i <= current ? 'bg-linear-to-l from-blush-500 to-blush-400' : i === current + 1 ? 'animate-pulse bg-blush-200' : 'bg-cream-300',
          )}
        />
      ))}
    </div>
  );
}
