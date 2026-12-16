import { formatRate } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';
import { useGetSarRatesQuery } from '../ordersApi';

/** The rates to offer: the owner's first, then the last ones used — each once, none of `exclude` (the plans' own). */
function useRateChoices(exclude) {
  const { data } = useGetSarRatesQuery();
  if (!data) return [];
  const choices = data.current != null ? [{ rate: data.current, owner: true }] : [];
  for (const rate of data.recent) if (rate !== data.current) choices.push({ rate, owner: false });
  return choices.filter((choice) => !exclude.includes(choice.rate)).slice(0, 5);
}

const NONE = [];

/**
 * One tap on a riyal rate (the owner's «تسعير شي إن» rate, the last ones used) — the rate can still be typed.
 *   exclude — rates offered already (the deposit plans) · label — the words before the chips
 */
export function RateChoices({ value, onPick, exclude = NONE, label = 'سعر الريال:', className }) {
  const choices = useRateChoices(exclude);
  if (!choices.length) return null;
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)} aria-label="أسعار ريال مقترحة">
      <span className="text-xs text-ink-muted">{label}</span>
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
