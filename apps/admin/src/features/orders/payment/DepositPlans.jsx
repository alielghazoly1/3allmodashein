import { BadgeCheck, Percent } from 'lucide-react';
import { formatMoney, formatRate, matchPlan, planQuote } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';

/**
 * One tap on a plan gives the order its rate. With the price typed, every plan says what the order comes to and the
 * deposit it asks for; with the amount received known, the plan that deposit pays for is pointed out (matchPlan) — the
 * pricer still decides.
 *   priceSar — the price typed (a number, or null) · received — the pounds that arrived (or null) · rate — the rate typed
 */
export function PlanChoices({ plans, priceSar, received, rate, onPick, className }) {
  if (!plans.length) return null;
  const match = matchPlan(plans, { orderPriceSar: priceSar, receivedAmount: received });

  return (
    <div className={cn('space-y-2', className)}>
      <p className="flex items-center gap-1.5 text-xs font-bold text-ink-soft">
        <Percent className="size-3.5 text-violet-600" aria-hidden /> خطط الديبوزيت — دوس على الخطة اللي العميل دفع بيها
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="خطط الديبوزيت">
        {plans.map((plan) => {
          const quote = planQuote(priceSar, plan);
          const active = rate === plan.rate;
          const fits = match?.plan.percent === plan.percent;
          return (
            <button
              key={plan.percent}
              type="button"
              onClick={() => onPick(plan.rate)}
              aria-pressed={active}
              className={cn(
                'relative rounded-2xl px-3 py-2.5 text-start ring-1 transition focus-visible:ring-4 focus-visible:ring-violet-200 focus-visible:outline-none',
                active ? 'bg-violet-600 text-white ring-violet-600' : 'bg-white text-ink ring-line hover:ring-violet-300',
              )}
            >
              <span className="flex items-baseline justify-between gap-2">
                <b className="text-base tabular-nums">{plan.percent}%</b>
                <span className={cn('text-xs font-semibold tabular-nums', active ? 'text-white/80' : 'text-ink-soft')}>الريال بـ {formatRate(plan.rate)}</span>
              </span>
              {quote && (
                <span className={cn('mt-1 block text-[11px] leading-relaxed tabular-nums', active ? 'text-white/85' : 'text-ink-muted')}>
                  الإجمالي {formatMoney(quote.total)}
                  <br />
                  مقدم {formatMoney(quote.deposit)} · باقي {formatMoney(quote.remaining)}
                </span>
              )}
              {fits && (
                <span
                  className={cn(
                    'mt-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold',
                    active ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
                  )}
                >
                  <BadgeCheck className="size-3" aria-hidden /> على قد اللي دفعه
                </span>
              )}
            </button>
          );
        })}
      </div>
      {received != null && priceSar != null && !match && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
          المبلغ اللي وصل ({formatMoney(received)}) أقل من مقدم أي خطة — راجع السعر أو كلّم العميل.
        </p>
      )}
    </div>
  );
}
