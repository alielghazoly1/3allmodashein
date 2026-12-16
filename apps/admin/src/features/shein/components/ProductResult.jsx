import { useState } from 'react';
import { ExternalLink, LoaderCircle, PackageX, Ruler, Star, Undo2 } from 'lucide-react';
import { formatCount, formatNumber } from '@3allmoda/shared';
import { Alert, Button, Card, RemoteImage, cn } from '@3allmoda/ui';
import { QtyStepper } from '../../../components/QtyStepper';
import { useSheinReading } from '../hooks/useSheinReading';
import { useProductChoice } from '../hooks/useProductChoice';
import { keepsDiscount, productSummary, shownAmount, sizePriceRange } from '../pricing';
import { CopySummaryButton } from './CopySummaryButton';
import { PlanQuotes } from './PlanQuotes';
import { PriceTag } from './PriceTag';
import { ProductGallery } from './ProductGallery';
import { ReadingError } from './ReadingError';
import { ReadingProgress } from './ReadingProgress';
import { SizePicker } from './SizePicker';

const COLORS = { one: 'لون واحد', two: 'لونين', few: 'ألوان', many: 'لون' };
/** Colours shown before «+N» (SHEIN lists up to 40). */
const FIRST_COLORS = 12;

/** The product's colours on SHEIN — each one is its own product (its own sizes and price), read when it is picked. */
function ColorChoices({ colors, value, reading, onPick }) {
  const [all, setAll] = useState(false);
  if (colors.length < 2) return null;

  const picked = colors.findIndex((color) => color.goodsId === value);
  const shown = all || colors.length <= FIRST_COLORS + 1 ? colors : colors.filter((_, index) => index < FIRST_COLORS || index === picked);

  return (
    <div className="space-y-2">
      <p className="text-sm font-bold text-ink">
        اللون: <span className="font-semibold text-ink-soft">{colors[picked]?.name || '—'}</span>
        <span className="ms-2 text-xs font-medium text-ink-muted">({formatCount(colors.length, COLORS)})</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {shown.map((color) => {
          const selected = color.goodsId === value;
          return (
            <button
              key={color.goodsId}
              type="button"
              onClick={() => onPick(color.goodsId)}
              aria-pressed={selected}
              aria-label={color.name}
              title={color.name}
              className={cn(
                'relative overflow-hidden rounded-2xl ring-2 transition focus-visible:ring-4 focus-visible:ring-blush-200 focus-visible:outline-none',
                selected ? 'ring-ink' : 'ring-line hover:ring-blush-300',
              )}
            >
              {color.image ? (
                <RemoteImage src={color.image} alt="" className="size-14" />
              ) : (
                <span className="grid size-14 place-items-center bg-cream-100 px-1 text-[11px] font-semibold text-ink-soft">{color.name}</span>
              )}
              {selected && reading && (
                <span className="absolute inset-0 grid place-items-center bg-white/60">
                  <LoaderCircle className="size-5 animate-spin text-ink" aria-hidden />
                </span>
              )}
            </button>
          );
        })}
        {shown.length < colors.length && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="grid size-14 place-items-center rounded-2xl bg-cream-100 text-sm font-bold text-ink-soft ring-2 ring-line transition hover:ring-blush-300 focus-visible:ring-4 focus-visible:ring-blush-200 focus-visible:outline-none"
            aria-label={`اعرض باقي الألوان (${formatNumber(colors.length - shown.length)})`}
          >
            <bdi dir="ltr">+{formatNumber(colors.length - shown.length)}</bdi>
          </button>
        )}
      </div>
      <p className="text-xs text-ink-muted">كل لون منتج لوحده في شي إن بمقاساته وسعره — بيتقرا لما تختاره.</p>
    </div>
  );
}

/** Another colour while SHEIN reads it (or why it couldn't): its photo, the reading, the colours, and the way back. */
function ColorReading({ color, reading, onBack, children }) {
  return (
    <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* SHEIN's swatch is an 80 px photo of the fabric: shown small over the photo's place, never stretched */}
      <div className="relative grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-3xl bg-cream-50 ring-1 ring-line">
        <span className="shimmer absolute inset-0" aria-hidden />
        <span className="relative flex flex-col items-center gap-2.5 px-4 text-center">
          {color?.image && <RemoteImage src={color.image} alt="" className="size-16 rounded-full shadow-soft ring-4 ring-white" />}
          {color?.name && <span className="text-sm font-bold text-ink-soft">{color.name}</span>}
        </span>
      </div>
      <div className="min-w-0 space-y-5">
        {reading.state === 'failed' ? (
          <ReadingError error={reading.error} onRetry={reading.retry} title="اللون ده مقدرناش نجيبه" />
        ) : (
          <ReadingProgress startedAt={reading.startedAt} title={color?.name ? `بنقرا اللون «${color.name}» من شي إن` : undefined} compact />
        )}
        {children}
        <Button variant="ghost" size="sm" icon={Undo2} onClick={onBack}>
          ارجع للون اللي في اللينك
        </Button>
      </div>
    </div>
  );
}

/** One product as chosen: size, quantity, total, and the summary for the customer. */
function ProductDetails({ product, rate, plans, colorsSlot }) {
  const choice = useProductChoice(product, rate);
  const [triedCopy, setTriedCopy] = useState(false);
  // sizes priced differently and none picked: the cheapest, as «يبدأ من» — never one size's price as if it were all
  const range = sizePriceRange(product.sizes);
  const fromPrice = !choice.size && Boolean(range?.varies);

  return (
    <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <ProductGallery images={product.images} name={product.name} />

      <div className="min-w-0 space-y-5">
        <div className="space-y-2">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-ink-muted">
            {product.store && <span>{product.store}</span>}
            {product.category && <span>{product.category}</span>}
            {product.rating != null && (
              <span className="inline-flex items-center gap-1 text-gold-700">
                <Star className="size-3.5 fill-current" aria-hidden /> {product.rating}
                {product.reviews != null && <span className="text-ink-muted">({formatNumber(product.reviews)} تقييم)</span>}
              </span>
            )}
          </p>
          <h2 className="text-lg leading-snug font-bold text-ink sm:text-xl">{product.name}</h2>
        </div>

        <PriceTag
          sar={fromPrice ? range.min : choice.unit}
          from={fromPrice}
          retailSar={!fromPrice && keepsDiscount(product.price, choice.size) ? product.price.retail : null}
          discountPercent={keepsDiscount(product.price, choice.size) ? product.price.discountPercent : null}
          rate={rate}
          size="lg"
        />

        {!product.inStock && (
          <Alert tone="warning" icon={PackageX} title="المنتج ده خلصان في شي إن السعودية">
            ممكن يرجع تاني — جرب "تحديث من شي إن" بعد شوية.
          </Alert>
        )}

        {colorsSlot}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-ink">
              المقاس{choice.size && <span className="font-semibold text-ink-soft">: {choice.size.label}</span>}
            </p>
            {product.sizeGuide && (
              <a href={product.sizeGuide} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-blush-700 hover:underline">
                <Ruler className="size-3.5" aria-hidden /> جدول المقاسات
              </a>
            )}
          </div>
          <SizePicker
            sizes={product.sizes}
            value={choice.size?.key ?? null}
            onChange={choice.setSize}
            basePrice={product.price.sale}
            rate={rate}
            invalid={triedCopy && choice.needsSize}
          />
          {triedCopy && choice.needsSize && <p className="text-[13px] font-medium text-rose-600">اختار المقاس الأول</p>}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 rounded-3xl bg-cream-50 p-4 ring-1 ring-line">
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-ink-muted">الكمية</p>
            <QtyStepper value={choice.qty} onChange={choice.setQty} max={choice.maxQty} label="كمية المنتج" />
          </div>
          <div className="text-end">
            <p className="text-xs font-bold text-ink-muted">الإجمالي{choice.qty > 1 && ` (${formatNumber(choice.qty)} قطع)`}</p>
            {fromPrice ? (
              <p className="text-sm font-semibold text-ink-muted">بيتحسب لما تختار المقاس</p>
            ) : (
              <p className="text-2xl font-extrabold text-ink tabular-nums">{choice.unit == null ? '—' : shownAmount(choice.total)}</p>
            )}
          </div>
          {!fromPrice && choice.unit != null && <PlanQuotes sar={choice.total.sar} plans={plans} className="w-full" />}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopySummaryButton
            text={() => productSummary({ product, size: choice.size, qty: choice.qty, rate, plans })}
            ready={!choice.needsSize}
            onNotReady={() => setTriedCopy(true)}
            disabled={choice.unit == null}
            disabledHint="السعر مش ظاهر في شي إن"
          />
          {product.link && (
            <a
              href={product.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-5 text-[15px] font-semibold text-ink transition hover:border-blush-300 hover:bg-blush-50/50"
            >
              <ExternalLink className="size-4" aria-hidden /> افتح في شي إن
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * A product read from SHEIN, with its colours. Another colour is read by its id (about a minute the first time, then
 * kept half an hour); until it is read, its sizes and price are not shown — never the last colour's by mistake.
 */
export function ProductResult({ product, rate, plans }) {
  const [goodsId, setGoodsId] = useState(product.goodsId);
  const original = goodsId === product.goodsId;
  const other = useSheinReading(original ? null : { goodsId });
  const shown = original ? product : other.result?.product;
  const choices = <ColorChoices colors={product.colors} value={goodsId} reading={!shown && other.state !== 'failed'} onPick={setGoodsId} />;

  return (
    <Card className="overflow-hidden">
      {shown ? (
        <ProductDetails key={shown.goodsId} product={shown} rate={rate} plans={plans} colorsSlot={choices} />
      ) : (
        <ColorReading color={product.colors.find((color) => color.goodsId === goodsId)} reading={other} onBack={() => setGoodsId(product.goodsId)}>
          {choices}
        </ColorReading>
      )}
    </Card>
  );
}
