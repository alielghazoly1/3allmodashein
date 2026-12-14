import { useState } from 'react';
import { ExternalLink, Info, PackageX, Ruler, ShoppingBag } from 'lucide-react';
import { formatCount, formatNumber, formatSar } from '@3allmoda/shared';
import { Alert, Card, CardHeader, RemoteImage, cn } from '@3allmoda/ui';
import { QtyStepper } from '../../../components/QtyStepper';
import { useBagChoices } from '../hooks/useBagChoices';
import { PIECES, bagSummary, keepsDiscount, lineTotal, optionsOf, shownAmount } from '../pricing';
import { CopySummaryButton } from './CopySummaryButton';
import { PriceTag } from './PriceTag';
import { SizeDialog } from './SizeDialog';

const PRODUCTS = { zero: 'مفيش منتجات', one: 'منتج واحد', two: 'منتجين', few: 'منتجات', many: 'منتج' };

const AVAILABILITY = {
  out_of_stock: { label: 'خلصان', className: 'bg-rose-50 text-rose-700 ring-rose-100' },
  unavailable: { label: 'مش متاح', className: 'bg-stone-100 text-stone-600 ring-stone-200' },
};

/** One item of the bag: counted or not, its options (the size the team changed stands out), quantity and total. */
function BagItem({ line, rate, onQty, onToggle, onChangeSize }) {
  const { item, included, qty, size, sar } = line;
  const total = lineTotal(sar, qty, rate);
  const badge = AVAILABILITY[item.availability];
  const options = optionsOf(item, size);
  const discounted = keepsDiscount(item.price, size);
  const inputId = `bag-item-${item.key}`;

  return (
    <li className={cn('flex gap-3 px-5 py-4 transition sm:gap-4 sm:px-6', !included && 'bg-cream-50/70')}>
      <input
        id={inputId}
        type="checkbox"
        checked={included}
        onChange={() => onToggle(item.key)}
        className="mt-1 size-5 shrink-0 accent-blush-600"
        aria-label={included ? 'شيله من الحساب' : 'ضيفه للحساب'}
      />
      <RemoteImage src={item.image} alt={item.name} className={cn('size-20 shrink-0 rounded-2xl ring-1 ring-line sm:size-24', !included && 'opacity-50')} />

      <div className={cn('min-w-0 flex-1 space-y-2', !included && 'opacity-60')}>
        <div className="flex items-start justify-between gap-3">
          <label htmlFor={inputId} className="line-clamp-2 cursor-pointer text-sm leading-snug font-semibold text-ink">
            {item.name}
          </label>
          {item.link && (
            <a href={item.link} target="_blank" rel="noopener noreferrer" className="shrink-0 text-ink-muted hover:text-blush-700" aria-label="افتح المنتج في شي إن" title="افتح في شي إن">
              <ExternalLink className="size-4" />
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {options.map((option) => (
            <span
              key={option}
              className={cn(
                'rounded-lg px-2 py-0.5 text-xs font-semibold ring-1',
                size && option === size.label ? 'bg-blush-600 text-white ring-blush-600' : 'bg-cream-100 text-ink-soft ring-line',
              )}
            >
              <bdi>{option}</bdi>
            </span>
          ))}
          {badge && <span className={cn('rounded-lg px-2 py-0.5 text-xs font-bold ring-1', badge.className)}>{badge.label}</span>}
          {item.otherOptions && item.goodsId && (
            <button type="button" onClick={() => onChangeSize(item)} className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-bold text-blush-700 hover:bg-blush-50">
              <Ruler className="size-3.5" aria-hidden /> {size ? 'تعديل المقاس' : 'غيّر المقاس'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <PriceTag sar={sar} retailSar={discounted ? item.price.retail : null} discountPercent={discounted ? item.price.discountPercent : null} rate={rate} size="sm" />
          <div className="flex items-center gap-3">
            <QtyStepper value={qty} onChange={(next) => onQty(item.key, next)} label={`كمية ${item.name}`} />
            <p className="min-w-24 text-end text-base font-extrabold text-ink tabular-nums">{sar == null ? '—' : shownAmount(total)}</p>
          </div>
        </div>
      </div>
    </li>
  );
}

/** A shared bag: every item as the customer picked it, what the team keeps, and the total in pounds. */
export function BagResult({ bag, rate }) {
  const { lines, totals, setQty, toggle, setSize } = useBagChoices(bag.items, rate);
  const [sizing, setSizing] = useState(null);
  const soldOut = bag.items.filter((item) => item.availability !== 'available').length;
  const kept = lines.filter((line) => line.included).length;

  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={ShoppingBag}
        title={bag.items.length ? `السلة فيها ${formatCount(bag.items.length, PRODUCTS)}` : 'السلة فاضية'}
        description={soldOut ? `${formatCount(soldOut, PRODUCTS)} مش متاح دلوقتي في شي إن — مش محسوب.` : 'كل المنتجات متاحة في شي إن.'}
      />

      <div className="px-5 pt-4 sm:px-6">
        <Alert tone="info" icon={Info}>
          شي إن مش بتبعت الكميات في لينك السلة — كل منتج محسوب قطعة واحدة. غيّر الكمية لو العميل عايز أكتر، وشيل علامة ✓ من أي منتج مش عايزه.
        </Alert>
      </div>

      {bag.items.length ? (
        <ul className="mt-2 divide-y divide-line/70">
          {lines.map((line) => (
            <BagItem key={line.item.key} line={line} rate={rate} onQty={setQty} onToggle={toggle} onChangeSize={setSizing} />
          ))}
        </ul>
      ) : (
        <div className="px-5 py-10 text-center sm:px-6">
          <PackageX className="mx-auto mb-2 size-8 text-ink-muted" aria-hidden />
          <p className="text-sm text-ink-soft">السلة دي فاضية — اتأكد إن العميل بعت اللينك بعد ما حط المنتجات.</p>
        </div>
      )}

      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-4 border-t border-line bg-white/95 px-5 py-4 backdrop-blur sm:px-6">
        <div>
          <p className="text-xs font-bold text-ink-muted">
            الإجمالي — {formatCount(kept, PRODUCTS)}، {formatCount(totals.pieces, PIECES)}
          </p>
          <p className="text-2xl font-extrabold text-ink tabular-nums">{shownAmount(totals)}</p>
          {totals.egp != null && <p className="text-xs font-semibold text-ink-muted tabular-nums">{formatSar(totals.sar)}</p>}
          {totals.missing > 0 && <p className="text-xs font-semibold text-amber-700">{formatNumber(totals.missing)} منتج من غير سعر — مش محسوب</p>}
        </div>
        <CopySummaryButton text={() => bagSummary({ lines, rate })} disabled={!totals.pieces} disabledHint="مفيش منتجات محسوبة" />
      </div>

      <SizeDialog
        item={sizing}
        current={sizing ? lines.find((line) => line.item.key === sizing.key)?.size : null}
        rate={rate}
        onPick={(size) => setSize(sizing.key, size)}
        onClose={() => setSizing(null)}
      />
    </Card>
  );
}
