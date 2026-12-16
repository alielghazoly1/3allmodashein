import { Calculator, HandCoins, PackageCheck, Wallet } from 'lucide-react';
import { formatMoney, formatRate, formatSar } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';

/**
 * An order's money, worked out (shared/payment.js orderBalance): the total in pounds (price × rate), the deposit and
 * its share, and — the number that matters — what is left to pay on delivery. `balance` null → the hint.
 *   compact — inside a card (no outer frame) · hint — what is still missing to work it out
 *   plan    — the deposit plan of this rate («خطط الديبوزيت»), named under the total
 */
export function BalanceBreakdown({ balance, priceSar, rate, plan, hint, compact = false, className }) {
  if (!balance) {
    return hint ? (
      <p className={cn('flex items-start gap-2 rounded-2xl bg-cream-100 px-3.5 py-3 text-xs leading-relaxed text-ink-soft', className)}>
        <Calculator className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden /> {hint}
      </p>
    ) : null;
  }

  const percent = Math.min(100, balance.depositPercent ?? 0);
  return (
    <div className={cn('space-y-3', !compact && 'rounded-2xl bg-cream-50 p-3.5 ring-1 ring-line', className)} aria-live="polite">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="flex items-center gap-1.5 text-ink-soft">
          <Calculator className="size-4 text-ink-muted" aria-hidden /> إجمالي الطلب
        </span>
        <span className="text-end">
          <b className="text-ink tabular-nums">{formatMoney(balance.total)}</b>
          <span className="block text-[11px] text-ink-muted tabular-nums">
            {formatSar(priceSar)} × {formatRate(rate)}
          </span>
          {plan && <span className="block text-[11px] font-bold text-violet-700">خطة ديبوزيت {plan.percent}%</span>}
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="flex items-center gap-1.5 text-ink-soft">
            <Wallet className="size-4 text-ink-muted" aria-hidden /> دفع ديبوزيت
          </span>
          <span className="tabular-nums">
            <b className="text-ink">{formatMoney(balance.paid)}</b>
            {balance.depositPercent != null && <span className="ms-1.5 rounded-full bg-violet-50 px-1.5 text-xs font-bold text-violet-700">{balance.depositPercent}%</span>}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-cream-200" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="نسبة الديبوزيت">
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${percent}%` }} />
        </div>
      </div>

      {balance.extra > 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-sky-50 px-3 py-2.5 text-sm ring-1 ring-sky-200">
          <span className="flex items-center gap-1.5 font-bold text-sky-900">
            <HandCoins className="size-4" aria-hidden /> دفع أكتر من الإجمالي
          </span>
          <b className="text-sky-900 tabular-nums">{formatMoney(balance.extra)}</b>
        </div>
      ) : (
        <div
          className={cn(
            'flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ring-1',
            balance.remaining > 0 ? 'bg-amber-50 ring-amber-200' : 'bg-emerald-50 ring-emerald-200',
          )}
        >
          <span className={cn('flex items-center gap-1.5 text-sm font-bold', balance.remaining > 0 ? 'text-amber-900' : 'text-emerald-800')}>
            <PackageCheck className="size-4" aria-hidden /> {balance.remaining > 0 ? 'الباقي عند الاستلام' : 'مدفوع بالكامل'}
          </span>
          {balance.remaining > 0 && <b className="text-lg text-amber-900 tabular-nums">{formatMoney(balance.remaining)}</b>}
        </div>
      )}
    </div>
  );
}
