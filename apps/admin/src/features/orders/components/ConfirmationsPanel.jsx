import { BadgeCheck, CircleDashed, CircleX, ShieldCheck, Split, TriangleAlert, Wallet } from 'lucide-react';
import { ORDER_STATUS as S, PRODUCTS, formatCount, formatDateTime, formatMoney, formatRelative } from '@3allmoda/shared';
import { RemoteImage, cn } from '@3allmoda/ui';

/** One confirmation: done (who, when) · waiting · a problem. */
function Step({ icon: Icon, title, state, by, at, note }) {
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
    </li>
  );
}

/** What is still missing for the order to be bought: its products, its price (in riyals, and its rate) — or both. */
function missing(order) {
  if (!order.products.length) return order.pricing ? 'متسعّر — فاضل المنتجات' : 'لسه متقسمش';
  return 'متقسم — فاضل سعر الأوردر بالريال وسعر الريال';
}

/**
 * The top of an order, on the left: the payment photo (a tap opens it) and the order's two steps before it is bought,
 * each its own person: «استلام المبلغ» by the payment reviewer, «التقسيم والتسعير» by «مسؤول التقسيم» — no separate
 * confirmation: once split and priced, the order is ready to be bought. Whoever splits sees the photo too; the
 * amounts only whoever sees money.
 */
export function ConfirmationsPanel({ order, onViewReceipt }) {
  const { paymentCheck, payment, pricing, readyToBuy } = order;
  const rejected = order.status === S.REJECTED;
  const balance = payment?.balance;
  const amounts =
    payment?.receivedAmount != null
      ? [`وصل ${formatMoney(payment.receivedAmount)}`, balance?.remaining > 0 && `باقي ${formatMoney(balance.remaining)} عند الاستلام`].filter(Boolean).join(' · ')
      : null;

  const paymentStep = paymentCheck
    ? { state: 'done', by: paymentCheck.by, at: paymentCheck.at, note: amounts }
    : { state: rejected ? 'bad' : 'waiting', note: rejected ? 'الدفع اترفض' : 'لسه متراجعش' };

  // ready: who priced it last, and when · priced once but the list emptied since: a warning · else what is missing
  const splitStep = readyToBuy
    ? {
        state: 'done',
        note: formatCount(order.products.length, PRODUCTS),
        // priced before who-priced was kept: no name to show (never «عضو اتشال»)
        ...(pricing && { by: pricing.by, at: pricing.at }),
      }
    : pricing && !order.products.length
      ? { state: 'warn', note: missing(order) }
      : { state: 'waiting', note: missing(order) };

  const allDone = Boolean(paymentCheck) && readyToBuy;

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
          <Step icon={Split} title="التقسيم والتسعير" {...splitStep} />
        </ul>
      </div>
      {allDone && (
        <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800">
          <ShieldCheck className="size-4" aria-hidden /> جاهز يتطلب من شين: المبلغ وصل، واتقسم واتسعّر
        </p>
      )}
    </section>
  );
}
