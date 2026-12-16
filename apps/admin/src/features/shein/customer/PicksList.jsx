import { Send, ShoppingBag, Trash2 } from 'lucide-react';
import { formatCount, formatNumber, formatSar } from '@3allmoda/shared';
import { Button, Card, RemoteImage } from '@3allmoda/ui';
import { QtyStepper } from '../../../components/QtyStepper';
import { PIECES, lineTotal, shownAmount, totalsOf } from '../pricing';
import { PlanQuotes } from '../components/PlanQuotes';

/** One product of the order: its photo, colour / size, quantity and price; removed with one tap (the page offers undo). */
function PickRow({ pick, rate, onQty, onRemove }) {
  const details = [pick.color, pick.size && `مقاس ${pick.size.label}`].filter(Boolean).join(' · ');
  return (
    <li className="flex gap-3 px-4 py-3.5">
      <RemoteImage src={pick.image} alt="" className="aspect-[3/4] w-16 shrink-0 rounded-xl ring-1 ring-line" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start gap-2">
          <p className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-snug font-semibold text-ink">{pick.name}</p>
          <button
            type="button"
            onClick={() => onRemove(pick)}
            className="-me-1.5 -mt-1 grid size-9 shrink-0 place-items-center rounded-xl text-ink-muted transition hover:bg-rose-50 hover:text-rose-700"
            aria-label={`شيل «${pick.name}» من الطلب`}
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        </div>
        {details && <p className="text-xs font-semibold text-ink-muted">{details}</p>}
        <div className="flex items-center justify-between gap-2">
          <QtyStepper value={pick.qty} onChange={(qty) => onQty(pick.id, qty)} max={pick.maxQty} label={`كمية ${pick.name}`} />
          <p className="text-sm font-extrabold text-ink tabular-nums">{pick.sar == null ? 'هنأكده معاك' : shownAmount(lineTotal(pick.sar, pick.qty, rate))}</p>
        </div>
      </div>
    </li>
  );
}

/**
 * «طلبك» — the products picked so far, their total, and «ابعت الطلب».
 *   <PicksList ref={orderRef} picks={order.picks} rate={rate} plans={plans} onQty={order.setQty} onRemove={remove} onSend={send} />
 * plans: «خطط الديبوزيت» — the total under each of them, under the order's total.
 */
export function PicksList({ ref, picks, rate, plans, onQty, onRemove, onSend }) {
  if (!picks.length) return null;
  const totals = totalsOf(picks, rate);

  return (
    <Card ref={ref} aria-label="طلبك" className="scroll-mt-24 overflow-hidden">
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink">
          <ShoppingBag className="size-5 text-blush-600" aria-hidden /> طلبك
        </h2>
        <span className="text-xs font-semibold text-ink-muted">
          {formatNumber(picks.length)} منتج · {formatCount(totals.pieces, PIECES)}
        </span>
      </header>

      <ul className="divide-y divide-line">
        {picks.map((pick) => (
          <PickRow key={pick.id} pick={pick} rate={rate} onQty={onQty} onRemove={onRemove} />
        ))}
      </ul>

      <footer className="space-y-3 border-t border-line bg-cream-50 px-4 py-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-bold text-ink">الإجمالي</span>
          <span className="text-end">
            <span className="block text-xl font-extrabold text-ink tabular-nums">{shownAmount(totals)}</span>
            {totals.egp != null && <span className="block text-xs font-semibold text-ink-muted tabular-nums">{formatSar(totals.sar)}</span>}
          </span>
        </div>
        {totals.missing > 0 && (
          <p className="text-xs font-semibold text-amber-800">{formatNumber(totals.missing)} منتج سعره مش ظاهر في شي إن — هنأكده معاك.</p>
        )}
        <PlanQuotes sar={totals.sar} plans={plans} />
        <Button size="lg" icon={Send} onClick={onSend} className="w-full">
          ابعت الطلب لينا
        </Button>
      </footer>
    </Card>
  );
}
