import { LoaderCircle } from 'lucide-react';
import { formatNumber, sheinImage } from '@3allmoda/shared';
import { RemoteImage, cn } from '@3allmoda/ui';

/**
 * The product's colours as SHEIN shows them: round swatches (small photos of the fabric, 2–4 KB each in WebP) in one
 * row the thumb swipes, the picked one ringed and named above. In SHEIN each colour is a product of its own: picking
 * one reads it, with a spinner on its swatch meanwhile.
 *   <ColorSwatches colors={product.colors} value={goodsId} loadingId={readingId} onChange={(goodsId) => …} />
 */
export function ColorSwatches({ colors, value, loadingId = null, fallbackName = null, onChange }) {
  const picked = colors.find((color) => color.goodsId === value);
  const name = picked?.name || fallbackName;
  if (colors.length < 2) {
    return name ? (
      <p className="text-sm font-bold text-ink">
        اللون: <span className="font-semibold text-ink-soft">{name}</span>
      </p>
    ) : null;
  }

  return (
    <section className="space-y-2" aria-label="الألوان">
      <p className="text-sm font-bold text-ink">
        اللون{name && <span className="font-semibold text-ink-soft">: {name}</span>}
        <span className="ms-1.5 text-xs font-semibold text-ink-muted">({formatNumber(colors.length)} لون)</span>
      </p>
      <div role="radiogroup" aria-label="اختار اللون" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
        {colors.map((color) => {
          const selected = color.goodsId === value;
          return (
            <button
              key={color.goodsId}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={color.name || 'لون'}
              title={color.name || undefined}
              onClick={() => onChange(color.goodsId)}
              className={cn(
                'relative size-12 shrink-0 rounded-full p-[3px] ring-2 transition focus-visible:ring-blush-400 focus-visible:outline-none',
                selected ? 'ring-ink' : 'ring-transparent hover:ring-line',
              )}
            >
              {color.image ? (
                <RemoteImage src={sheinImage(color.image, 96)} alt="" className="size-full rounded-full ring-1 ring-black/10" />
              ) : (
                <span className="grid size-full place-items-center rounded-full bg-cream-200 text-[10px] font-bold text-ink-soft ring-1 ring-black/10">
                  {(color.name || '؟').slice(0, 2)}
                </span>
              )}
              {color.goodsId === loadingId && (
                <span className="absolute inset-[3px] grid place-items-center rounded-full bg-white/70">
                  <LoaderCircle className="size-5 animate-spin text-ink" aria-hidden />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
