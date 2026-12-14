import { useState } from 'react';
import { toast } from 'sonner';
import { Link2, Link2Off, PackageOpen } from 'lucide-react';
import { describeSheinLink, requestImageLinkSchema } from '@3allmoda/shared';
import { Button, Field, Input, Modal, RemoteImage, cn, getErrorMessage, notifyError } from '@3allmoda/ui';
import { useLinkRequestImageMutation } from '../ordersApi';
import { productLabel } from '../shortages/productLabel';

/**
 * The product links to pick from: the order's products first (as the team split the bag, with their photo), then the
 * product links the customer wrote — each link once. Bag links are left out: a photo shows one product.
 */
function linkChoices(order) {
  const seen = new Set();
  const choices = [];
  order.products.forEach((product, index) => {
    if (!product.link || seen.has(product.link)) return;
    seen.add(product.link);
    choices.push({ link: product.link, number: index + 1, title: productLabel(product), image: product.images[0] ?? product.photo ?? null });
  });
  for (const link of order.links) {
    const info = describeSheinLink(link);
    if (info.kind !== 'product' || seen.has(link)) continue;
    seen.add(link);
    choices.push({ link, number: null, title: info.title ?? `منتج #${info.goodsId}`, image: null, fromCustomer: true });
  }
  return choices;
}

/**
 * Ties one photo the customer sent to the SHEIN link of the product it shows: picked from the split products, or
 * pasted (e.g. while opening the customer's bag). Team only — the customer keeps seeing their photos as they sent them.
 */
export function PhotoLinkDialog({ order, image, number, onClose }) {
  const [linkRequestImage, { isLoading }] = useLinkRequestImageMutation();
  const choices = linkChoices(order);
  const [picked, setPicked] = useState(image.link ?? '');
  const [typed, setTyped] = useState(image.link && !choices.some((choice) => choice.link === image.link) ? image.link : '');
  const [error, setError] = useState(null);
  const value = typed.trim() || picked;

  const save = async (link) => {
    const parsed = requestImageLinkSchema.safeParse({ link });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'لينك غير صالح');
      return;
    }
    try {
      await linkRequestImage({ id: order.id, imageRef: image.ref, link: parsed.data.link }).unwrap();
      toast.success(parsed.data.link ? `الصورة ${number} بقت منتج في «منتجات الطلب»` : `اتشال اللينك من الصورة ${number}`);
      onClose();
    } catch (err) {
      if (err?.status === 422) setError(getErrorMessage(err));
      else notifyError(err);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      icon={Link2}
      title={`ربط الصورة ${number} بلينك المنتج`}
      description="الصق لينك المنتج اللي في الصورة من الباج، والصورة هتبقى منتج في «منتجات الطلب» — أو اختاره لو موجود. للفريق بس."
      footer={
        <>
          {image.link && (
            <Button variant="danger-soft" icon={Link2Off} loading={isLoading} onClick={() => save(null)} className="me-auto">
              شيل اللينك
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Link2} loading={isLoading} disabled={!value || value === image.link} onClick={() => save(value)}>
            اربط
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="mx-auto w-40 overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line">
          <RemoteImage src={image.thumbUrl} className="aspect-square w-full" />
        </div>

        {choices.length > 0 && (
          <div className="max-h-60 space-y-2 overflow-y-auto pe-1" role="radiogroup" aria-label="منتجات الطلب">
            {choices.map((choice) => {
              const checked = !typed.trim() && picked === choice.link;
              return (
                <label
                  key={choice.link}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-2xl border p-2 transition',
                    checked ? 'border-blush-400 bg-blush-50/70 ring-2 ring-blush-200' : 'border-line bg-white hover:border-blush-200',
                  )}
                >
                  <input
                    type="radio"
                    name="photo-link"
                    checked={checked}
                    onChange={() => {
                      setPicked(choice.link);
                      setTyped('');
                      setError(null);
                    }}
                    className="sr-only"
                  />
                  {choice.image ? (
                    <RemoteImage src={choice.image.thumbUrl} className="size-11 shrink-0 rounded-xl ring-1 ring-line" />
                  ) : (
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-cream-100 text-ink-muted ring-1 ring-line" aria-hidden>
                      <PackageOpen className="size-5" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      {choice.number && (
                        <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-md bg-violet-50 px-1 text-[11px] font-bold text-violet-700 tabular-nums">
                          {choice.number}
                        </span>
                      )}
                      <span className="min-w-0 truncate text-sm font-semibold text-ink">{choice.title}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-muted" dir="ltr">
                      {choice.fromCustomer ? 'من كلام العميل · ' : ''}#{describeSheinLink(choice.link).goodsId ?? ''}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        )}

        <Field
          label={choices.length ? 'أو الصق لينك المنتج' : 'لينك المنتج من SHEIN'}
          htmlFor="photo-link-input"
          hint="افتح الباج اللي العميل بعتها، وانسخ لينك المنتج اللي في الصورة."
          error={error}
        >
          <Input
            id="photo-link-input"
            dir="ltr"
            inputMode="url"
            autoComplete="off"
            placeholder="https://ar.shein.com/…-p-12345678.html"
            invalid={Boolean(error)}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setError(null);
            }}
          />
        </Field>
      </div>
    </Modal>
  );
}
