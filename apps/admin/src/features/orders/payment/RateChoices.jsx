import { formatRate } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';
import { useGetSarRatesQuery } from '../ordersApi';

/** The rates to offer: the owner's first, then the last ones used — each once. */
function useRateChoices() {
  const { data } = useGetSarRatesQuery();
  if (!data) return [];
  const choices = data.current != null ? [{ rate: data.current, owner: true }] : [];
  for (const rate of data.recent) if (rate !== data.current) choices.push({ rate, owner: false });
  return choices.slice(0, 5);
}

/** One tap on a riyal rate (the owner's «تسعير شي إن» rate, the last ones used) — the rate can still be typed. */
export function RateChoices({ value, onPick, className }) {
  const choices = useRateChoices();
  if (!choices.length) return null;
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)} aria-label="أسعار ريال مقترحة">
      <span className="text-xs text-ink-muted">سعر الريال:</span>
      {choices.map(({ rate, owner }) => {
        const active = value === rate;
        return (
          <button
            key={rate}
            type="button"
            onClick={() => onPick(rate)}
            aria-pressed={active}
            title={owner ? 'سعر الريال اللي المالك حاطه في «تسعير شي إن»' : 'اتستخدم في طلبات قبل كده'}
            className={cn(
              'rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ring-1 transition',
              active ? 'bg-ink text-white ring-ink' : 'bg-white text-ink-soft ring-line hover:text-ink hover:ring-blush-300',
            )}
          >
            {formatRate(rate)}
            {owner && <span className={cn('ms-1 font-semibold', active ? 'text-white/70' : 'text-gold-700')}>· المالك</span>}
          </button>
        );
      })}
    </div>
  );
}
