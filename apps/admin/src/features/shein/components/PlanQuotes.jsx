import { Percent } from 'lucide-react';
import { formatMoney, formatRate, planQuote } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';

/**
 * What the riyals come to under each deposit plan («خطط الديبوزيت»): the total, what is paid first and what is left on
 * delivery — so the customer picks how much to pay first. Nothing without plans or a price.
 *   <PlanQuotes sar={totals.sar} plans={plans} />
 */
export function PlanQuotes({ sar, plans = [], className }) {
  const quotes = plans.map((plan) => ({ plan, quote: planQuote(sar, plan) })).filter(({ quote }) => quote);
  if (!quotes.length) return null;

  return (
    <div className={cn('space-y-1.5', className)}>
      <p className="flex items-center gap-1.5 text-xs font-bold text-ink-soft">
        <Percent className="size-3.5 text-violet-600" aria-hidden /> طرق الدفع
      </p>
      <ul className="grid gap-1.5">
        {quotes.map(({ plan, quote }) => (
          <li key={plan.percent} className="rounded-xl bg-white px-3 py-2 ring-1 ring-line">
            <p className="flex items-baseline justify-between gap-2">
              <b className="text-sm text-ink tabular-nums">مقدم {plan.percent}%</b>
              <b className="text-sm text-ink tabular-nums">{formatMoney(quote.total)}</b>
            </p>
            <p className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-[11px] text-ink-muted tabular-nums">
              <span>الريال بـ {formatRate(plan.rate)}</span>
              <span>
                دلوقتي {formatMoney(quote.deposit)}
                {quote.remaining > 0 && <> · عند الاستلام {formatMoney(quote.remaining)}</>}
              </span>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
