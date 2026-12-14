import { Minus, Plus } from 'lucide-react';
import { ORDER_LIMITS, toLatinDigits } from '@3allmoda/shared';

/** − 2 + : the quantity of a product (Arabic digits typed are fine). */
export function QtyStepper({ value, onChange, label, max = ORDER_LIMITS.maxProductQty }) {
  const qty = Number(value) || 1;
  const set = (next) => onChange(Math.min(max, Math.max(1, next)));
  const step = 'grid h-full w-9 place-items-center text-ink-soft transition hover:bg-blush-50 hover:text-ink disabled:pointer-events-none disabled:opacity-35';

  return (
    <div dir="ltr" role="group" aria-label={label} className="inline-flex h-10 shrink-0 items-stretch overflow-hidden rounded-xl border border-line bg-white">
      <button type="button" onClick={() => set(qty - 1)} disabled={qty <= 1} className={step} aria-label="قلّل الكمية">
        <Minus className="size-4" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={qty}
        onChange={(event) => {
          const next = Number(toLatinDigits(event.target.value).replace(/\D/g, ''));
          if (next) set(next);
        }}
        aria-label="الكمية"
        className="w-10 border-x border-line text-center text-sm font-bold text-ink tabular-nums outline-none focus:bg-blush-50/60"
      />
      <button type="button" onClick={() => set(qty + 1)} disabled={qty >= max} className={step} aria-label="زوّد الكمية">
        <Plus className="size-4" />
      </button>
    </div>
  );
}
