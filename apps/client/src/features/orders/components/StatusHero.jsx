import { CUSTOMER_FLOW, ORDER_STATUS, STATUS_META, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Card, CopyButton, Ltr, OrderProgress, StatusBadge, StatusIcon, cn } from '@3allmoda/ui';

/** Big status card at the top of the order page: where is my order right now? */
export function StatusHero({ order }) {
  const meta = STATUS_META[order.status];
  const waiting = order.status === ORDER_STATUS.PENDING;

  return (
    <Card className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-brand-glow" aria-hidden />
      <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
        <StatusIcon
          status={order.status}
          className={cn('size-16 rounded-3xl', waiting && 'animate-pulse-ring')}
          iconClassName="size-8"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <StatusBadge status={order.status} />
            <span className="text-xs text-ink-muted" title={formatDateTime(order.updatedAt)}>
              آخر تحديث {formatRelative(order.updatedAt)}
            </span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-[28px]">{meta?.title}</h1>
          <p className="mt-1 leading-relaxed text-ink-soft">{meta?.description}</p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white/80 px-4 py-3 backdrop-blur sm:block sm:text-center">
          <p className="text-xs text-ink-muted">رقم الطلب</p>
          <div className="flex items-center gap-1">
            <Ltr className="text-lg font-extrabold tracking-wider">{order.code}</Ltr>
            <CopyButton value={order.code} label="نسخ رقم الطلب" />
          </div>
        </div>
      </div>
      <div className="relative border-t border-line/70 bg-white/60 px-5 py-4 sm:px-7">
        <OrderProgress status={order.status} flow={CUSTOMER_FLOW} />
      </div>
    </Card>
  );
}
