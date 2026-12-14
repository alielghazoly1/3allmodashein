import { useState } from 'react';
import { Check, Link2, Link2Off, PencilLine, X } from 'lucide-react';
import { describeSheinLink, firstSheinLink } from '@3allmoda/shared';
import { Button, RemoteImage, cn, inputClass } from '@3allmoda/ui';

/**
 * The SHEIN link in a pasted / typed text — alone or inside the app's share message (null: none, or a bag link:
 * a photo shows one product). Short share links (onelink…) are taken: they open the product.
 */
function productLinkIn(text) {
  const link = firstSheinLink(text);
  return link && describeSheinLink(link).kind !== 'bag' ? link : null;
}

/** The link box of one photo, under the grid: paste the product's link from the bag and it is done. */
function PhotoLinkForm({ photo, number, linked, onSave, onUnlink, onCancel }) {
  const [value, setValue] = useState(linked?.link ?? '');
  const [error, setError] = useState(null);

  const save = (text) => {
    const link = productLinkIn(text);
    if (!link) {
      setError(firstSheinLink(text) ? 'ده لينك باج — حط لينك المنتج اللي في الصورة نفسه' : 'مفيش لينك SHEIN في الكلام ده — انسخ لينك المنتج من الموقع أو التطبيق');
      return;
    }
    onSave(link);
  };

  return (
    <div className="flex gap-3 rounded-2xl border border-blush-200 bg-white p-3 shadow-sm">
      <RemoteImage src={photo.thumbUrl} className="size-16 shrink-0 rounded-xl ring-1 ring-line" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-xs font-bold text-ink">
          {linked ? `تغيير لينك الصورة ${number}` : `لينك المنتج اللي في الصورة ${number}`}
          <span className="font-normal text-ink-muted"> — من الباج اللي العميل بعتها</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            dir="ltr"
            autoFocus
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError(null);
            }}
            onPaste={(event) => {
              const text = event.clipboardData?.getData('text') ?? '';
              if (!productLinkIn(text)) return;
              event.preventDefault();
              save(text); // a pasted product link is applied at once
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                save(value);
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                onCancel();
              }
            }}
            placeholder="الصق لينك المنتج هنا"
            aria-label={`لينك المنتج اللي في الصورة ${number}`}
            aria-invalid={Boolean(error) || undefined}
            className={cn(inputClass(Boolean(error)), 'h-10 min-w-48 flex-1 text-sm')}
          />
          <Button size="sm" icon={Check} disabled={!value.trim()} onClick={() => save(value)}>
            {linked ? 'غيّر' : 'إضافة'}
          </Button>
          <Button size="sm" variant="ghost" icon={X} onClick={onCancel} aria-label="إلغاء" />
        </div>
        {error && (
          <p className="text-xs font-semibold text-rose-600" role="alert">
            {error}
          </p>
        )}
        {linked && (
          <button type="button" onClick={onUnlink} className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline">
            <Link2Off className="size-3.5" aria-hidden /> شيل اللينك من الصورة
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The photos the customer sent, in «تقسيم المنتجات»: under each one «إضافة لينك» — the team opens the customer's
 * bag, copies the link of the product in the photo and pastes it here: the photo becomes a product of the list below
 * (or joins the product that already has that link). Once linked, the photo shows its product's number and
 * «تغيير اللينك».
 *   products — the editor's list · onLink(ref, link) · onUnlink(ref) · onOpen(index) — the photo big
 */
export function CustomerPhotos({ photos, products, onLink, onUnlink, onOpen, onReveal }) {
  const [editing, setEditing] = useState(null); // a photo's ref
  const productOf = (ref) => {
    const index = products.findIndex((product) => product.photo === ref);
    return index === -1 ? null : { number: index + 1, link: products[index].link, key: products[index].key };
  };
  const linkedCount = photos.filter((photo) => productOf(photo.ref)).length;
  const editingIndex = photos.findIndex((photo) => photo.ref === editing);

  return (
    <div className="space-y-2.5">
      <p className="flex flex-wrap items-center gap-x-2 text-xs">
        <span className="font-bold text-ink-soft">صور العميل ({photos.length})</span>
        <span className={cn('font-semibold', linkedCount === photos.length ? 'text-emerald-700' : 'text-ink-muted')}>
          {linkedCount === 0
            ? '— حط لينك المنتج على كل صورة وهتبقى منتج في القايمة تحت'
            : linkedCount === photos.length
              ? '— كلها بقت منتجات ✓'
              : `— ${linkedCount} من ${photos.length} بقت منتجات`}
        </span>
      </p>

      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="صور العميل">
        {photos.map((photo, index) => {
          const product = productOf(photo.ref);
          const active = editing === photo.ref;
          const clean = product?.link ? firstSheinLink(product.link) : null;
          const info = clean ? describeSheinLink(clean) : null;
          return (
            <li key={photo.ref} className="min-w-0 space-y-1">
              <button
                type="button"
                onClick={() => onOpen(index)}
                className={cn(
                  'group relative block aspect-square w-full overflow-hidden rounded-xl bg-cream-200',
                  active ? 'ring-2 ring-blush-400' : product ? 'ring-2 ring-emerald-400' : 'ring-1 ring-line',
                )}
                aria-label={`عرض صورة العميل ${index + 1}`}
              >
                <RemoteImage src={photo.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
                <span className="absolute start-1 top-1 grid h-5 min-w-5 place-items-center rounded-md bg-ink/65 px-1 text-[11px] font-bold text-white tabular-nums backdrop-blur">
                  {index + 1}
                </span>
                {product && (
                  <span className="absolute inset-x-1 bottom-1 truncate rounded-md bg-emerald-600/90 px-1 text-center text-[11px] font-bold text-white backdrop-blur">
                    منتج {product.number}
                    {info?.goodsId && (
                      <span dir="ltr" className="font-semibold opacity-80">
                        {' '}
                        #{info.goodsId}
                      </span>
                    )}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setEditing(active ? null : photo.ref)}
                aria-expanded={active}
                className={cn(
                  'flex w-full items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-bold transition',
                  product
                    ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100'
                    : 'border border-dashed border-blush-300 text-blush-700 hover:bg-blush-50',
                  active && 'bg-blush-100 ring-blush-300',
                )}
              >
                {product ? <PencilLine className="size-3" aria-hidden /> : <Link2 className="size-3" aria-hidden />}
                {product ? 'تغيير اللينك' : 'إضافة لينك'}
              </button>
            </li>
          );
        })}
      </ul>

      {editingIndex !== -1 && (
        <PhotoLinkForm
          key={editing}
          photo={photos[editingIndex]}
          number={editingIndex + 1}
          linked={productOf(editing)}
          onSave={(link) => {
            onLink(editing, link);
            setEditing(null);
            onReveal?.();
          }}
          onUnlink={() => {
            onUnlink(editing);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      )}
    </div>
  );
}
