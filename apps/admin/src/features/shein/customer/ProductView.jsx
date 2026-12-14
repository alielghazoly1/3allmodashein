import { useRef, useState } from 'react';
import { PackageX, ShoppingBag, Star, Undo2 } from 'lucide-react';
import { formatCount, formatNumber, formatSar } from '@3allmoda/shared';
import { Alert, Button, cn } from '@3allmoda/ui';
import { QtyStepper } from '../../../components/QtyStepper';
import { useProductChoice } from '../hooks/useProductChoice';
import { useSheinReading } from '../hooks/useSheinReading';
import { PIECES, keepsDiscount, shownAmount, shownPrice, sizePriceRange } from '../pricing';
import { PriceTag } from '../components/PriceTag';
import { SizePicker } from '../components/SizePicker';
import { SwipeGallery } from './SwipeGallery';
import { ColorSwatches } from './ColorSwatches';
import { SizeChart, SizeMeasurements } from './SizeChart';
import { ProductFacts } from './ProductFacts';
import { CustomerReadingError } from './CustomerReadingError';

/**
 * The product shown — photos, name, price, the colours (a slot), size, quantity, details and «أضف للطلب» — mounted
 * again for each colour (its photos and sizes are its own). The bar is the last thing in it, so it stays at the
 * bottom of the screen from the photos down to the details.
 */
function ShownProduct({ product, rate, colours, busy, onAdd, barClassName }) {
  const choice = useProductChoice(product, rate);
  const [askSize, setAskSize] = useState(false);
  const sizes = useRef(null);
  // sizes priced differently and none picked: the cheapest, as «يبدأ من» — never one size's price as if it were all
  const range = sizePriceRange(product.sizes);
  const fromPrice = !choice.size && Boolean(range?.varies);
  const soldOut = !product.inStock || (product.sizes.length > 0 && !product.sizes.some((size) => size.inStock));
  const discounted = keepsDiscount(product.price, choice.size);
  const measurements = product.measurements ?? [];

  const add = () => {
    if (choice.needsSize) {
      setAskSize(true);
      sizes.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    onAdd({ product, size: choice.size, qty: choice.qty, maxQty: choice.maxQty, sar: choice.unit });
  };

  return (
    <div className="space-y-5">
      <SwipeGallery images={product.images} name={product.name} busy={busy && 'بنجيب اللون ده من شي إن…'} />

      <div className="space-y-1.5">
        {(product.store || product.rating != null) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-ink-muted">
            {product.store && <span>{product.store}</span>}
            {product.rating != null && (
              <span className="inline-flex items-center gap-1 text-gold-700">
                <Star className="size-3.5 fill-current" aria-hidden /> {product.rating}
                {product.reviews != null && <span className="text-ink-muted">({formatNumber(product.reviews)} تقييم)</span>}
              </span>
            )}
          </p>
        )}
        <h2 className="text-base leading-relaxed font-bold text-ink">{product.name}</h2>
      </div>

      <PriceTag
        sar={fromPrice ? range.min : choice.unit}
        from={fromPrice}
        retailSar={!fromPrice && discounted ? product.price.retail : null}
        discountPercent={discounted ? product.price.discountPercent : null}
        rate={rate}
        size="lg"
      />

      {soldOut && (
        <Alert tone="warning" icon={PackageX} title="المنتج ده خلصان في شي إن">
          اختار لون تاني، أو ابعت لنا لينك منتج تاني.
        </Alert>
      )}

      {colours}

      <div className={cn('space-y-5 transition-opacity', busy && 'pointer-events-none opacity-50')} aria-busy={busy || undefined}>
        <section ref={sizes} className="scroll-mt-28 space-y-2.5" aria-label="المقاس">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-ink">
              المقاس
              {choice.size && (
                <span className="font-semibold text-ink-soft">
                  : <bdi dir="ltr">{choice.size.label}</bdi>
                </span>
              )}
            </p>
            <SizeChart measurements={measurements} selected={choice.size?.label} />
          </div>
          <SizePicker
            sizes={product.sizes}
            value={choice.size?.key ?? null}
            onChange={(key) => {
              choice.setSize(key);
              setAskSize(false);
            }}
            basePrice={product.price.sale}
            rate={rate}
            invalid={askSize && choice.needsSize}
          />
          {askSize && choice.needsSize && (
            <p role="alert" className="text-[13px] font-semibold text-rose-600">
              اختار المقاس الأول
            </p>
          )}
          {choice.size && <SizeMeasurements measurements={measurements} size={choice.size.label} />}
        </section>

        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-ink">الكمية</p>
          <QtyStepper value={choice.qty} onChange={choice.setQty} max={choice.maxQty} label="الكمية" />
        </div>
      </div>

      <ProductFacts details={product.details} />

      <div className={cn('sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20', barClassName)}>
        <div className="flex items-center gap-3 rounded-2xl bg-white/95 p-2.5 ps-4 shadow-lg ring-1 ring-line backdrop-blur">
          <div className="min-w-0 flex-1">
            {fromPrice ? (
              <>
                <p className="text-sm font-bold text-ink">اختار المقاس</p>
                <p className="text-[11px] font-semibold text-ink-muted tabular-nums">يبدأ من {shownPrice(range.min, rate)}</p>
              </>
            ) : (
              <>
                <p className="text-lg leading-tight font-extrabold text-ink tabular-nums">{choice.unit == null ? 'السعر هنأكده معاك' : shownAmount(choice.total)}</p>
                <p className="text-[11px] font-semibold text-ink-muted tabular-nums">
                  {formatCount(choice.qty, PIECES)}
                  {choice.total.egp != null && ` · ${formatSar(choice.total.sar)}`}
                </p>
              </>
            )}
          </div>
          <Button size="lg" icon={ShoppingBag} onClick={add} disabled={soldOut || busy} className="shrink-0">
            أضف للطلب
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * One product as the customer picks it: photos, price, colours (each read from SHEIN when tapped — it is a product
 * of its own there), sizes with SHEIN's chart, quantity, details — and «أضف للطلب».
 *   <ProductView key={product.goodsId} product={product} rate={rate} onAdd={({ product, size, qty, maxQty, sar }) => …} />
 * `barClassName`: where the bar sits on the customers' site (above its bottom navigation).
 */
export function ProductView({ product: original, rate, onAdd, teamNotes = false, barClassName }) {
  const [wanted, setWanted] = useState(null); // another colour's goodsId; null: the link's own
  const colour = useSheinReading(wanted ? { goodsId: wanted } : null);
  const [shown, setShown] = useState(original);

  // a colour once read replaces the product shown; until then the last one stays (dimmed)
  const read = colour.result?.product;
  if (wanted && read?.goodsId === wanted && read !== shown) setShown(read);
  if (!wanted && shown !== original) setShown(original);

  const loadingId = wanted && shown.goodsId !== wanted && colour.state !== 'failed' ? wanted : null;
  const backTo = shown.goodsId === original.goodsId ? null : shown.goodsId;

  return (
    <ShownProduct
      key={shown.goodsId}
      product={shown}
      rate={rate}
      busy={Boolean(loadingId)}
      onAdd={onAdd}
      barClassName={barClassName}
      colours={
        <div className="space-y-3">
          <ColorSwatches
            colors={original.colors}
            value={wanted ?? original.goodsId}
            loadingId={loadingId}
            fallbackName={shown.color}
            onChange={(goodsId) => setWanted(goodsId === original.goodsId ? null : goodsId)}
          />
          {wanted && colour.state === 'failed' && (
            <div className="space-y-2">
              <CustomerReadingError error={colour.error} onRetry={colour.retry} teamNote={teamNotes} />
              {wanted !== shown.goodsId && (
                <Button size="sm" variant="ghost" icon={Undo2} onClick={() => setWanted(backTo)}>
                  ارجع للون {shown.color ?? 'اللي كان'}
                </Button>
              )}
            </div>
          )}
        </div>
      }
    />
  );
}
