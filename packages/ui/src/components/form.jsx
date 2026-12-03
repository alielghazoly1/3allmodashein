import { useState } from 'react';
import { CircleAlert, Eye, EyeOff, Lock } from 'lucide-react';
import { PASSWORD_STRENGTH_LABELS, passwordScore } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';
import { EgyptFlag } from './brand.jsx';

export const inputClass = (invalid) =>
  cn(
    'block h-12 w-full rounded-xl border bg-white px-3.5 text-base text-ink outline-none transition-[border-color,box-shadow] placeholder:text-ink-muted/70',
    'focus:border-blush-400 focus:ring-4 focus:ring-blush-100 disabled:bg-cream-200 disabled:text-ink-muted',
    invalid ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : 'border-line hover:border-blush-200',
  );

/** Label + input + hint + error, with consistent spacing everywhere. */
export function Field({ label, htmlFor, hint, error, optional = false, action, className, children }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">
            {label}
            {optional && <span className="ms-1 font-normal text-ink-muted">(اختياري)</span>}
          </label>
          {action}
        </div>
      )}
      {children}
      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-[13px] font-medium text-rose-600">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
      {hint && <div className="text-[13px] leading-relaxed text-ink-muted">{hint}</div>}
    </div>
  );
}

export function Input({ className, invalid = false, icon: Icon, dir, ...props }) {
  const input = (
    <input
      dir={dir}
      aria-invalid={invalid || undefined}
      className={cn(inputClass(invalid), Icon && 'ps-10', className)}
      {...props}
    />
  );
  if (!Icon) return input;
  // the wrapper takes the input's direction so the icon sits on the same side as the padding
  return (
    <div className="relative" dir={dir}>
      <Icon className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted" aria-hidden />
      {input}
    </div>
  );
}

export function TextArea({ className, invalid = false, ...props }) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={cn(inputClass(invalid), 'h-auto min-h-28 resize-y py-3 leading-relaxed', className)}
      {...props}
    />
  );
}

export function PasswordInput({ className, invalid = false, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted" aria-hidden />
      <input
        type={visible ? 'text' : 'password'}
        aria-invalid={invalid || undefined}
        className={cn(inputClass(invalid), 'ps-10 pe-12', className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        className="absolute end-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-ink-muted transition hover:bg-blush-50 hover:text-ink"
        aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
      >
        {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
      </button>
    </div>
  );
}

/** Egyptian mobile input: fixed +20 prefix, numeric keypad on phones. */
export function PhoneInput({ className, invalid = false, ...props }) {
  return (
    <div
      dir="ltr"
      className={cn(
        'flex h-12 w-full overflow-hidden rounded-xl border bg-white transition-[border-color,box-shadow] focus-within:ring-4',
        invalid
          ? 'border-rose-400 focus-within:border-rose-500 focus-within:ring-rose-100'
          : 'border-line hover:border-blush-200 focus-within:border-blush-400 focus-within:ring-blush-100',
        className,
      )}
    >
      <span className="flex items-center gap-2 border-e border-line bg-cream-100 px-3 text-[15px] font-semibold text-ink-soft select-none">
        <EgyptFlag className="h-3.5 w-5 rounded-[3px] shadow-sm" />
        +20
      </span>
      <input
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="010 1234 5678"
        maxLength={20}
        aria-invalid={invalid || undefined}
        className="h-full min-w-0 flex-1 bg-transparent px-3 text-base tracking-wide text-ink outline-none placeholder:text-ink-muted/60"
        {...props}
      />
    </div>
  );
}

const STRENGTH_COLORS = ['bg-rose-500', 'bg-orange-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-600'];

export function PasswordStrength({ password }) {
  if (!password) return null;
  const score = passwordScore(password);
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn('h-1.5 flex-1 rounded-full transition-colors duration-300', i < Math.max(score, 1) ? STRENGTH_COLORS[score] : 'bg-cream-300')}
          />
        ))}
      </div>
      <span className="text-xs font-semibold text-ink-soft">قوة كلمة المرور: {PASSWORD_STRENGTH_LABELS[score]}</span>
    </div>
  );
}

/** Small counter under text areas: 120 / 500 */
export function CharCount({ value = '', max }) {
  const length = value.length;
  return (
    <span dir="ltr" className={cn('text-xs tabular-nums', length > max ? 'font-semibold text-rose-600' : 'text-ink-muted')}>
      {length} / {max}
    </span>
  );
}
