import { Link, useNavigate } from 'react-router';
import { AlarmClock, Camera, ChevronLeft, Eye, ImageIcon, Link2, Mic, PackageOpen, UserRound } from 'lucide-react';
import { PERMISSIONS as P, formatDateTime, formatMoney, formatPhone, formatRelative, formatWaited } from '@3allmoda/shared';
import { Ltr, OrderProgress, Skeleton, StatusBadge, cn, useNow } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { orderRowDelay } from '../lateness';
import { StaffSteps } from './StaffSteps';
import { GshChip } from '../../batches/components/BatchBadges';
import { ShortageChip } from '../shortages/ShortageChip';
import { PricedChip } from './PricedChip';

/** The box that picks a row (bulk actions). Its own click never opens the order. */
function PickBox({ checked, disabled, label, onChange, className }) {
  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      onClick={(event) => event.stopPropagation()}
      aria-label={label}
      className={cn('size-5 shrink-0 cursor-pointer rounded-md accent-blush-600 disabled:cursor-not-allowed disabled:opacity-40', className)}
    />
  );
}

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

/** «عرض»: the order in a window over the list (its own tap never picks or opens the row). */
function PreviewButton({ order, onPreview }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onPreview(order);
      }}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-blush-700 transition hover:bg-blush-50"
      aria-label={`عرض طلب ${order.code}`}
      title="عرض الطلب"
    >
      <Eye className="size-4" aria-hidden />
      عرض
    </button>
  );
}

/** A card of the phone list: opens the order — or, while picking rows, picks it. */
function OrderCardShell({ order, selection, children }) {
  const base = 'block rounded-2xl border bg-white p-4 transition';
  if (!selection) {
    return (
      <Link to={`/orders/${order.id}`} className={cn(base, 'border-line/80 active:bg-blush-50/50')}>
        {children}
      </Link>
    );
  }
  const can = selection.canSelect(order);
  return (
    <div
      role="button"
      tabIndex={can ? 0 : -1}
      aria-pressed={selection.has(order.id)}
      onClick={() => can && selection.toggle(order)}
      onKeyDown={(event) => {
        if (can && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          selection.toggle(order);
        }
      }}
      className={cn(base, selection.has(order.id) ? 'border-blush-300 bg-blush-50/70' : 'border-line/80', !can && 'opacity-60')}
    >
      {children}
    </div>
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
 *   selection    — pick rows for a bulk action: { has(id), toggle(order), setMany(orders, on), canSelect(order) }
 *                  (a tap on a row picks it instead of opening it; the order code still opens it)
 *   onPreview    — while picking: a look inside the order in a window (onPreview(order))
 */
export function OrdersTable({
  orders,
  isLoading,
  hideCustomer = false,
  compact = false,
  highlight,
  flagLate = false,
  selection = null,
  onPreview,
  emptyText = 'مفيش طلبات هنا.',
  className,
}) {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const showAmount = can(P.FINANCE_READ) && !compact;

  if (isLoading) return <LoadingRows />;
  if (!orders?.length) return <p className="px-4 py-12 text-center text-sm text-ink-muted">{emptyText}</p>;

  const selectable = selection ? orders.filter((order) => selection.canSelect(order)) : [];
  const allPicked = selectable.length > 0 && selectable.every((order) => selection.has(order.id));
  const openOrPick = (order) => {
    if (!selection) navigate(`/orders/${order.id}`);
    else if (selection.canSelect(order)) selection.toggle(order);
  };

  return (
    // @container: the table appears only when THIS box is wide enough (not the screen) — cards otherwise
    <div className={cn('@container', className)}>
      {/* Wide */}
      <table className="hidden w-full text-sm @3xl:table">
        <thead>
          <tr className="border-b border-line text-xs text-ink-muted">
            {selection && (
              <th className="w-12 ps-4">
                <PickBox
                  checked={allPicked}
                  disabled={!selectable.length}
                  label={allPicked ? 'إلغاء تحديد الكل' : 'تحديد كل الطلبات اللي ينفع تتحدد'}
                  onChange={() => selection.setMany(selectable, !allPicked)}
                />
              </th>
            )}
            <th className="px-4 py-3 text-start font-semibold">رقم الطلب</th>
            {!hideCustomer && <th className="px-4 py-3 text-start font-semibold">العميل</th>}
            <th className="px-4 py-3 text-start font-semibold">الحالة</th>
            {!compact && <th className="px-4 py-3 text-start font-semibold">الفريق</th>}
            {!compact && <th className="px-4 py-3 text-start font-semibold">المحتوى</th>}
            {showAmount && <th className="px-4 py-3 text-start font-semibold">المبلغ الواصل</th>}
            <th className="px-4 py-3 text-start font-semibold">تاريخ الطلب</th>
            <th className="w-10" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {orders.map((order) => (
            <tr
              key={order.id}
              onClick={() => openOrPick(order)}
              aria-selected={selection ? selection.has(order.id) : undefined}
              className={cn(
                'group cursor-pointer transition hover:bg-blush-50/40',
                selection?.has(order.id) && 'bg-blush-50/70',
                selection && !selection.canSelect(order) && 'cursor-default opacity-60',
              )}
            >
              {selection && (
                <td className="ps-4">
                  <PickBox
                    checked={selection.has(order.id)}
                    disabled={!selection.canSelect(order)}
                    label={`تحديد طلب ${order.code}`}
                    onChange={() => selection.toggle(order)}
                  />
                </td>
              )}
              <td className="px-4 py-3.5">
                <span className="inline-flex items-center gap-1">
                  <Link to={`/orders/${order.id}`} className="font-bold text-ink hover:text-blush-700" onClick={(event) => event.stopPropagation()}>
                    <Ltr className="tracking-wide">{order.code}</Ltr>
                  </Link>
                  {onPreview && <PreviewButton order={order} onPreview={onPreview} />}
                </span>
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
                  {order.batch && <GshChip batch={order.batch} />}
                  <PricedChip order={order} />
                  <ShortageChip count={order.openShortages} />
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
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {order.linksCount > 0 && (
                      <span className="inline-flex items-center gap-1" title="لينكات SHEIN">
                        <Link2 className="size-3.5" aria-hidden /> {order.linksCount}
                        <span className="sr-only">لينك</span>
                      </span>
                    )}
                    {order.imagesCount > 0 && (
                      <span className="inline-flex items-center gap-1" title="صور من العميل">
                        <ImageIcon className="size-3.5" aria-hidden /> {order.imagesCount}
                        <span className="sr-only">صور من العميل</span>
                      </span>
                    )}
                    {order.hasVoice && (
                      <span className="inline-flex items-center gap-1 text-blush-700" title="فيه فويس من العميل">
                        <Mic className="size-3.5" aria-hidden /> <span className="text-xs font-semibold">فويس</span>
                      </span>
                    )}
                    {order.itemsCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-violet-700" title="عدد المنتجات (من التسعير)">
                        <PackageOpen className="size-3.5" aria-hidden /> {order.itemsCount}
                        <span className="sr-only">منتج</span>
                      </span>
                    )}
                    {order.photosCount > 0 && (
                      <span className="inline-flex items-center gap-1" title="صور الفرز">
                        <Camera className="size-3.5" aria-hidden /> {order.photosCount}
                        <span className="sr-only">صور فرز</span>
                      </span>
                    )}
                    {!order.linksCount && !order.imagesCount && !order.hasVoice && !order.photosCount && <span className="text-ink-muted">—</span>}
                  </span>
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
            <OrderCardShell order={order} selection={selection}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2.5">
                  {selection && (
                    <PickBox
                      checked={selection.has(order.id)}
                      disabled={!selection.canSelect(order)}
                      label={`تحديد طلب ${order.code}`}
                      onChange={() => selection.toggle(order)}
                    />
                  )}
                  {selection ? (
                    <>
                      <Link to={`/orders/${order.id}`} onClick={(event) => event.stopPropagation()} className="font-bold tracking-wide hover:text-blush-700">
                        <Ltr>{order.code}</Ltr>
                      </Link>
                      {onPreview && <PreviewButton order={order} onPreview={onPreview} />}
                    </>
                  ) : (
                    <Ltr className="font-bold tracking-wide">{order.code}</Ltr>
                  )}
                </span>
                <StatusBadge status={order.status} size="sm" />
                <PricedChip order={order} />
                <ShortageChip count={order.openShortages} />
              </div>
              {order.batch && <GshChip batch={order.batch} className="mt-2" />}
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
            </OrderCardShell>
          </li>
        ))}
      </ul>
    </div>
  );
}
