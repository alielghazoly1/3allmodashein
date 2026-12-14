import { BadgeCheck, Calculator } from 'lucide-react';
import { ORDER_STATUS } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';

/**
 * On a row waiting to be bought (payment confirmed): «جاهز يتطلب» (priced: it can enter a GSH) or «مستني التسعير» — no
 * GSH before «مسؤول التسعير» prices it. Other stages: nothing (it matters before the GSH).
 */
export function PricedChip({ order, className }) {
  if (order.status !== ORDER_STATUS.PAYMENT_VERIFIED) return null;
  const done = order.readyToBuy;
  const Icon = done ? BadgeCheck : Calculator;
  return (
    <span
      title={done ? 'اتسعّر — ينفع يتطلب في GSH' : 'مينفعش يدخل GSH قبل ما مسؤول التسعير يسعّره'}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold ring-1',
        done ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200',
        className,
      )}
    >
      <Icon className="size-3" aria-hidden /> {done ? 'جاهز يتطلب' : 'مستني التسعير'}
    </span>
  );
}
