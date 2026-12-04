import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { Card, cn } from '@3allmoda/ui';

const BADGE_TONES = {
  rose: 'bg-rose-600 text-white',
  amber: 'bg-amber-100 text-amber-900 ring-1 ring-amber-300',
};

/**
 * A small round number that asks for attention: «1» on a section with a late message.
 * `label` says what it counts, for screen readers (the number alone means nothing).
 */
export function CountBadge({ count, label, tone = 'rose', className }) {
  if (!count) return null;
  return (
    <span className={cn('inline-grid h-6 min-w-6 shrink-0 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums', BADGE_TONES[tone], className)}>
      <span aria-hidden>{count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * A card that opens on demand. Closed, it is one line: its title, a short summary and a badge when something needs
 * the team. Its content is mounted only while it is open — a closed section loads nothing from the server.
 */
export function CollapsibleCard({ id, icon: Icon, title, summary, badge, description, open, onToggle, className, children }) {
  const fallbackId = useId();
  const key = id ?? fallbackId;
  const panelId = `${key}-panel`;
  const toggleId = `${key}-toggle`;

  return (
    <Card id={id} className={cn('scroll-mt-24', className)}>
      <h2>
        <button
          id={toggleId}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className={cn(
            'group flex w-full items-center gap-3 rounded-3xl px-4 py-3.5 text-start transition hover:bg-cream-50 focus-visible:ring-2 focus-visible:ring-blush-300 focus-visible:outline-none sm:px-5',
            open && 'rounded-b-none',
          )}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-blush-50 text-blush-600 ring-1 ring-blush-100" aria-hidden>
            <Icon className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold text-ink">{title}</span>
            {summary && <span className="mt-0.5 block text-sm leading-snug text-ink-soft">{summary}</span>}
          </span>
          {badge}
          <ChevronDown className={cn('size-5 shrink-0 text-ink-muted transition-transform duration-200 group-hover:text-ink', open && 'rotate-180')} aria-hidden />
        </button>
      </h2>
      <div id={panelId} role="region" aria-labelledby={toggleId} hidden={!open} className="border-t border-line/70">
        {open && (
          <>
            {description && <p className="px-5 pt-4 text-sm leading-relaxed text-ink-muted sm:px-6">{description}</p>}
            {children}
          </>
        )}
      </div>
    </Card>
  );
}
