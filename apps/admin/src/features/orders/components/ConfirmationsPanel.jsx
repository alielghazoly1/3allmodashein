import { BadgeCheck, CircleDashed, CircleX, ShieldCheck, Split, TriangleAlert, Wallet } from 'lucide-react';
import { ORDER_STATUS as S, formatDateTime, formatMoney, formatRelative } from '@3allmoda/shared';
import { Button, RemoteImage, cn } from '@3allmoda/ui';
import { useSplitConfirmation } from '../products/useSplitConfirmation';

/** One confirmation: done (who, when) · waiting · a problem. */
function Step({ icon: Icon, title, state, by, at, note, action }) {
  const tone = {
    done: 'text-emerald-700',
    waiting: 'text-ink-muted',
    warn: 'text-amber-700',
    bad: 'text-rose-700',
  }[state];
  const StateIcon = { done: BadgeCheck, waiting: CircleDashed, warn: TriangleAlert, bad: CircleX }[state];

  return (
    <li className="flex items-start gap-2">
      <StateIcon className={cn('mt-0.5 size-4 shrink-0', tone)} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
          <Icon className="size-3.5 text-ink-muted" aria-hidden /> {title}
        </p>
        <p className={cn('text-xs font-semibold', tone)} title={at ? formatDateTime(at) : undefined}>
          {by !== undefined ? (
            <>
              {by ?? 'عضو اتشال'}
              {at && <span className="font-normal text-ink-muted"> · {formatRelative(at)}</span>}
            </>
          ) : (
            note
          )}
        </p>
        {by !== undefined && note && <p className="text-[11px] text-ink-muted">{note}</p>}
      </div>
      {action}
    </li>
  );
}

/**
 * The top of an order, on the left: the payment photo (a tap opens it) and the order's two confirmations — each its
 * own step and person: «استلام المبلغ» by the payment reviewer, «تأكيد التقسيم» by whoever splits. Whoever splits
 * sees the photo too; the amounts only whoever sees money.
 */
export function ConfirmationsPanel({ order, onViewReceipt }) {
  const split = useSplitConfirmation(order);
  const { paymentCheck, payment } = order;
  const rejected = order.status === S.REJECTED;
  const balance = payment?.balance;
  const amounts =
    payment?.receivedAmount != null
      ? [`وصل ${formatMoney(payment.receivedAmount)}`, balance?.remaining > 0 && `باقي ${formatMoney(balance.remaining)} عند الاستلام`].filter(Boolean).join(' · ')
      : null;

  const paymentStep = paymentCheck
    ? { state: 'done', by: paymentCheck.by, at: paymentCheck.at, note: amounts }
    : { state: rejected ? 'bad' : 'waiting', note: rejected ? 'الدفع اترفض' : 'لسه متراجعش' };

  const splitStep = order.split
    ? {
        state: order.split.edited ? 'warn' : 'done',
        by: order.split.by,
        at: order.split.at,
        note: order.split.edited ? 'المنتجات اتعدّلت بعد التأكيد — راجعها وأكّد تاني' : null,
      }
    : {
        state: 'waiting',
        note: !order.products.length ? 'لسه متقسمش' : split.canConfirm && !split.priced ? 'متقسم — فاضل السعر وسعر الريال' : 'المنتجات جاهزة — لسه متأكدتش',
      };

  const allDone = paymentCheck && order.split && !order.split.edited;

  return (
    <section
      aria-label="تأكيد الطلب"
      className={cn('w-full shrink-0 rounded-2xl bg-white p-2.5 shadow-sm ring-1 sm:w-80', allDone ? 'ring-emerald-200' : 'ring-line')}
    >
      <div className="flex gap-3">
        {order.receipt && (
          <button
            type="button"
            onClick={onViewReceipt}
            className="group relative size-16 shrink-0 overflow-hidden rounded-xl bg-cream-200 ring-1 ring-line"
            aria-label="فتح صورة الدفع"
            title="صورة الدفع"
          >
            <RemoteImage src={order.receipt.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-110" />
            <span className="absolute inset-x-0 bottom-0 bg-ink/60 py-0.5 text-center text-[10px] font-bold text-white">صورة الدفع</span>
          </button>
        )}
        <ul className="min-w-0 flex-1 space-y-2">
          <Step icon={Wallet} title="استلام المبلغ" {...paymentStep} />
          <Step
            icon={Split}
            title="تأكيد التقسيم"
            {...splitStep}
            action={
              split.needed && (
                <Button size="sm" variant="success" icon={BadgeCheck} loading={split.confirming} onClick={split.confirm} className="shrink-0">
                  أكّد
                </Button>
              )
            }
          />
        </ul>
      </div>
      {allDone && (
        <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800">
          <ShieldCheck className="size-4" aria-hidden /> الطلب متأكد: المبلغ والتقسيم
        </p>
      )}
    </section>
  );
}
