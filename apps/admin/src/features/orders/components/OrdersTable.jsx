import { Link, useNavigate } from 'react-router';
import { AlarmClock, ChevronLeft, Images, Link2, UserRound } from 'lucide-react';
import { PERMISSIONS as P, formatDateTime, formatMoney, formatPhone, formatRelative, formatWaited } from '@3allmoda/shared';
import { Ltr, OrderProgress, Skeleton, StatusBadge, cn, useNow } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { orderRowDelay } from '../lateness';
import { StaffSteps } from './StaffSteps';

/** Who did the latest step ("بواسطة مريم"), or the customer for a new order. */
function LastStep({ step, className }) {
  if (!step) return null;
  return (
    <p className={cn('flex items-center gap-1 text-[11px] text-ink-muted', className)} title={`${formatDateTime(step.at)}`}>
      <UserRound className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{step.by ? `بواسطة ${step.by}` : 'من العميل'}</span>
    </p>
  );
}

/**
 * «متأخر · بقاله 4 أيام» — the order stayed in its stage longer than the stage allows (shared LATE_AFTER_HOURS).
 * Re-checked on the shared clock, so an order turns late by itself while the page is open.
 */
function LateBadge({ order, className }) {
  const now = useNow();
  const delay = orderRowDelay(order, now);
  if (!delay.late) return null;
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200', className)}
      title={`المرحلة دي المفروض متزيدش عن ${formatWaited(delay.limitMs)}`}
    >
      <AlarmClock className="size-3 shrink-0" aria-hidden />
      متأخر · بقاله {formatWaited(delay.inStageMs)}
    </span>
  );
}

function LoadingRows() {
  return (
    <div className="space-y-2 p-2">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </div>
  );
}

/**
 * Orders list — a table on desktop, stacked cards on phones.
 *   hideCustomer — on a customer's own page
 *   compact      — fewer columns (dashboard widget)
 *   highlight    — a team member's id: their steps stand out in the "الفريق" column
 *   flagLate     — mark the orders that stayed too long in their stage («متأخر»)
 */
export function OrdersTable({
  orders,
  isLoading,
  hideCustomer = false,
  compact = false,
  highlight,
  flagLate = false,
  emptyText = 'مفيش طلبات هنا.',
  className,
}) {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const showAmount = can(P.FINANCE_READ) && !compact;

  if (isLoading) return <LoadingRows />;
  if (!orders?.length) return <p className="px-4 py-12 text-center text-sm text-ink-muted">{emptyText}</p>;

  return (
    // @container: the table appears only when THIS box is wide enough (not the screen) — cards otherwise
    <div className={cn('@container', className)}>
      {/* Wide */}
      <table className="hidden w-full text-sm @3xl:table">
        <thead>
          <tr className="border-b border-line text-xs text-ink-muted">
            <th className="px-4 py-3 text-start font-semibold">رقم الطلب</th>
            {!hideCustomer && <th className="px-4 py-3 text-start font-semibold">العميل</th>}
            <th className="px-4 py-3 text-start font-semibold">الحالة</th>
            {!compact && <th className="px-4 py-3 text-start font-semibold">الفريق</th>}
            {!compact && <th className="px-4 py-3 text-start font-semibold">اللينكات</th>}
            {showAmount && <th className="px-4 py-3 text-start font-semibold">المبلغ الواصل</th>}
            <th className="px-4 py-3 text-start font-semibold">تاريخ الطلب</th>
            <th className="w-10" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {orders.map((order) => (
            <tr
              key={order.id}
              onClick={() => navigate(`/orders/${order.id}`)}
              className="group cursor-pointer transition hover:bg-blush-50/40"
            >
              <td className="px-4 py-3.5">
                <Link to={`/orders/${order.id}`} className="font-bold text-ink hover:text-blush-700" onClick={(event) => event.stopPropagation()}>
                  <Ltr className="tracking-wide">{order.code}</Ltr>
                </Link>
              </td>
              {!hideCustomer && (
                <td className="px-4 py-3.5">
                  <p className="font-semibold">{order.customer?.name}</p>
                  <p className="text-xs text-ink-muted">
                    <Ltr>{formatPhone(order.customer?.phone)}</Ltr>
                  </p>
                </td>
              )}
              <td className="px-4 py-3.5">
                <div className={cn('space-y-2', flagLate ? 'w-40' : 'w-36')}>
                  <StatusBadge status={order.status} size="sm" />
                  <OrderProgress status={order.status} />
                  {flagLate && <LateBadge order={order} />}
                  <LastStep step={order.lastStep} />
                </div>
              </td>
              {!compact && (
                <td className="px-4 py-3.5">
                  <StaffSteps steps={order.steps} highlight={highlight} emptyText="لسه محدش اشتغل عليه" className="max-w-56" />
                </td>
              )}
              {!compact && (
                <td className="px-4 py-3.5 text-ink-soft tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Link2 className="size-3.5" /> {order.linksCount}
                  </span>
                  {order.photosCount > 0 && (
                    <span className="ms-3 inline-flex items-center gap-1">
                      <Images className="size-3.5" /> {order.photosCount}
                    </span>
                  )}
                </td>
              )}
              {showAmount && <td className="px-4 py-3.5 font-semibold tabular-nums">{order.receivedAmount != null ? formatMoney(order.receivedAmount) : '—'}</td>}
              <td className="px-4 py-3.5">
                <p className="text-ink-soft">{formatDateTime(order.createdAt)}</p>
                <p className="text-xs text-ink-muted">{formatRelative(order.createdAt)}</p>
              </td>
              <td className="px-2">
                <ChevronLeft className="size-4 text-ink-muted transition group-hover:-translate-x-0.5 group-hover:text-blush-600" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Narrow */}
      <ul className="space-y-2 @3xl:hidden">
        {orders.map((order) => (
          <li key={order.id}>
            <Link
              to={`/orders/${order.id}`}
              className={cn('block rounded-2xl border border-line/80 bg-white p-4 transition active:bg-blush-50/50')}
            >
              <div className="flex items-center justify-between gap-2">
                <Ltr className="font-bold tracking-wide">{order.code}</Ltr>
                <StatusBadge status={order.status} size="sm" />
              </div>
              {flagLate && <LateBadge order={order} className="mt-2" />}
              {!hideCustomer && (
                <p className="mt-2 text-sm">
                  <span className="font-semibold">{order.customer?.name}</span>
                  <span className="text-ink-muted">
                    {' '}
                    · <Ltr>{formatPhone(order.customer?.phone)}</Ltr>
                  </span>
                </p>
              )}
              <div className="mt-2 flex items-center justify-between gap-3 text-xs text-ink-muted">
                <span className="shrink-0">{formatRelative(order.createdAt)}</span>
                <LastStep step={order.lastStep} className="min-w-0 justify-end" />
                {showAmount && order.receivedAmount != null && <span className="shrink-0 font-semibold text-ink">{formatMoney(order.receivedAmount)}</span>}
              </div>
              {!compact && <StaffSteps steps={order.steps} highlight={highlight} className="mt-2.5" />}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
