import { cn, inputClass } from '@3allmoda/ui';

const CURRENCIES = { EGP: 'ج.م', SAR: 'ر.س' };

/**
 * An amount (EGP unless `currency="SAR"`: an order's price on SHEIN). Accepts Arabic digits and thousands
 * separators (the shared schema converts them).
 */
export function MoneyInput({ invalid = false, currency = 'EGP', className, ...props }) {
  return (
    <div className="relative">
      <input
        type="text"
        inputMode="decimal"
        dir="ltr"
        autoComplete="off"
        placeholder="0"
        aria-invalid={invalid || undefined}
        className={cn(inputClass(invalid), 'pe-14 text-start text-lg font-semibold tabular-nums', className)}
        {...props}
      />
      <span className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-muted">{CURRENCIES[currency]}</span>
    </div>
  );
}
