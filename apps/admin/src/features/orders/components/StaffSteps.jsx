import { ACTIVITY_META, STATUS_ACTIVITY, STATUS_META, formatDateTime } from '@3allmoda/shared';
import { STATUS_ICONS, cn, statusTone } from '@3allmoda/ui';

const firstName = (name) => name?.trim().split(/\s+/)[0] ?? 'عضو اتمسح';

/** "تأكيد الدفع", "فرز الطلب"… — what the team member did at this step. */
const stepLabel = (status) => ACTIVITY_META[STATUS_ACTIVITY[status]]?.label ?? STATUS_META[status]?.label ?? status;

/**
 * Who did each step of an order — one chip per step, in order: the step's icon + the person's name.
 *   <StaffSteps steps={order.steps} highlight={memberId} />
 * Hover (or a screen reader) gives the full sentence: "تأكيد الدفع — مريم أحمد · 3 ديسمبر 3:45 م".
 *   highlight — a team member's id: their steps stand out (orders filtered by that member)
 *   inline    — inside a link or another inline element (renders spans with list roles)
 */
export function StaffSteps({ steps, highlight, emptyText, inline = false, className }) {
  const List = inline ? 'span' : 'ul';
  const Item = inline ? 'span' : 'li';
  if (!steps?.length) return emptyText ? <span className={cn('block text-[11px] text-ink-muted', className)}>{emptyText}</span> : null;

  return (
    <List role={inline ? 'list' : undefined} className={cn('flex flex-wrap gap-1', className)} aria-label="مين اشتغل على الطلب">
      {steps.map((step) => {
        const Icon = STATUS_ICONS[step.status];
        const name = step.by?.name ?? 'عضو اتمسح';
        const sentence = `${stepLabel(step.status)} — ${name} · ${formatDateTime(step.at)}`;
        return (
          <Item
            key={`${step.status}-${step.at}`}
            role={inline ? 'listitem' : undefined}
            title={sentence}
            className={cn(
              'inline-flex max-w-32 items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
              statusTone(step.status).soft,
              highlight && step.by?.id === highlight && 'ring-2 ring-blush-500',
            )}
          >
            {Icon && <Icon className="size-3 shrink-0" aria-hidden />}
            <span className="truncate" aria-hidden>
              {firstName(step.by?.name)}
            </span>
            <span className="sr-only">{sentence}</span>
          </Item>
        );
      })}
    </List>
  );
}
