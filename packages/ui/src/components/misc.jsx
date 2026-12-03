import { Check, Copy } from 'lucide-react';
import { initials } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';
import { useClipboard } from '../hooks/useClipboard.js';

export function Avatar({ name, className }) {
  return (
    <span
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full bg-linear-to-br from-blush-200 to-gold-200 text-sm font-bold text-blush-900 ring-2 ring-white',
        className,
      )}
      aria-hidden
    >
      {initials(name) || '؟'}
    </span>
  );
}

/** Icon button that copies `value` and briefly shows a check mark. */
export function CopyButton({ value, label = 'نسخ', className }) {
  const { copy, copied } = useClipboard();
  return (
    <button
      type="button"
      onClick={() => copy(value)}
      className={cn(
        'inline-grid size-8 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-blush-50 hover:text-ink',
        copied && 'text-emerald-600 hover:text-emerald-600',
        className,
      )}
      aria-label={copied ? 'تم النسخ' : label}
      title={copied ? 'تم النسخ' : label}
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
    </button>
  );
}

/** Label / value row for detail panels. */
export function InfoRow({ label, children, className }) {
  return (
    <div className={cn('flex items-center justify-between gap-4 py-2.5 text-sm', className)}>
      <span className="text-ink-muted">{label}</span>
      <span className="min-w-0 text-end font-semibold text-ink wrap-anywhere">{children}</span>
    </div>
  );
}

/** Wraps LTR content (phone numbers, codes, links) so it reads correctly inside Arabic text. */
export function Ltr({ className, children }) {
  return (
    <bdi dir="ltr" className={cn('font-medium', className)}>
      {children}
    </bdi>
  );
}
