import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { PackageX, PackageSearch } from 'lucide-react';
import { SHORTAGE_LIMITS, shortageSchema } from '@3allmoda/shared';
import { Button, Field, Input, Modal, RemoteImage, TextArea, applyServerErrors, cn, notifyError } from '@3allmoda/ui';
import { useAddShortageMutation } from '../ordersApi';
import { productLabel } from './productLabel';

const QUICK = ['القطعة مجتش خالص', 'جت ناقصة قطعة', 'جت بمقاس غلط', 'جت بلون غلط', 'جت تالفة'];

/** One choice of «أنهي منتج»: its photo, number and name (or «حاجة مش في القايمة»). */
function ProductChoice({ checked, onSelect, number, title, image, hint }) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-3 rounded-2xl border p-2 transition',
        checked ? 'border-rose-400 bg-rose-50/70 ring-2 ring-rose-200' : 'border-line bg-white hover:border-rose-200',
      )}
    >
      <input type="radio" name="shortage-product" checked={checked} onChange={onSelect} className="sr-only" />
      {image ? (
        <RemoteImage src={image.thumbUrl} className="size-11 shrink-0 rounded-xl ring-1 ring-line" />
      ) : (
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-cream-100 text-ink-muted ring-1 ring-line" aria-hidden>
          <PackageSearch className="size-5" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          {number && <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-md bg-violet-50 px-1 text-[11px] font-bold text-violet-700 tabular-nums">{number}</span>}
          <span className="min-w-0 truncate text-sm font-semibold text-ink">{title}</span>
        </span>
        {hint && <span className="mt-0.5 block truncate text-xs text-ink-muted">{hint}</span>}
      </span>
    </label>
  );
}

/**
 * «سجّل نقص» — the sorting team picks the product that came short (or «حاجة مش في القايمة»), writes what is missing
 * and how many pieces. Team only: the customer never sees it.
 */
export function AddShortageDialog({ order, open, onClose }) {
  const [addShortage] = useAddShortageMutation();
  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(shortageSchema), defaultValues: { product: null, what: '', qty: 1 } });
  const product = useWatch({ control, name: 'product' });
  const products = order.products.filter((item) => item.id);

  const close = () => {
    reset();
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      await addShortage({ id: order.id, ...values }).unwrap();
      toast.success('اتسجل النقص — هيفضل ظاهر على الطلب لحد ما يتحل');
      close();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['product', 'what', 'qty'])) notifyError(err);
    }
  });

  return (
    <Modal
      open={open}
      onClose={close}
      icon={PackageX}
      title="تسجيل نقص في الطلب"
      description="للفريق بس — العميل مش بيشوفه. بيفضل ظاهر على الطلب لحد ما حد يكتب اتحل إزاي."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            إلغاء
          </Button>
          <Button type="submit" form="shortage-form" variant="danger" icon={PackageX} loading={isSubmitting}>
            سجّل النقص
          </Button>
        </>
      }
    >
      <form id="shortage-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="أنهي منتج؟" error={errors.product?.message}>
          <div className="max-h-64 space-y-2 overflow-y-auto pe-1" role="radiogroup" aria-label="المنتج اللي فيه النقص">
            {products.map((item, index) => (
              <ProductChoice
                key={item.id}
                checked={product === item.id}
                onSelect={() => setValue('product', item.id, { shouldValidate: true })}
                number={index + 1}
                title={productLabel(item)}
                image={item.images[0] ?? item.photo}
                hint={item.qty > 1 ? `الكمية ×${item.qty}` : item.note || null}
              />
            ))}
            <ProductChoice
              checked={!product}
              onSelect={() => setValue('product', null, { shouldValidate: true })}
              title={products.length ? 'حاجة مش في القايمة' : 'الطلب لسه متقسمش — اكتب المنتج في الوصف'}
            />
          </div>
        </Field>

        <div className="flex flex-wrap gap-2">
          {QUICK.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => setValue('what', text, { shouldValidate: true })}
              className="rounded-full border border-line bg-cream-50 px-3 py-1.5 text-xs font-semibold text-ink-soft transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
            >
              {text}
            </button>
          ))}
        </div>
        <Field label="إيه اللي ناقص؟" htmlFor="shortage-what" error={errors.what?.message}>
          <TextArea
            id="shortage-what"
            rows={3}
            maxLength={SHORTAGE_LIMITS.maxWhatLength}
            invalid={Boolean(errors.what)}
            placeholder="مثلاً: البلوزة البيضا مقاس M مجتش"
            {...register('what')}
          />
        </Field>
        <Field label="عدد القطع الناقصة" htmlFor="shortage-qty" error={errors.qty?.message} className="max-w-40">
          <Input id="shortage-qty" inputMode="numeric" dir="ltr" invalid={Boolean(errors.qty)} {...register('qty')} />
        </Field>
      </form>
    </Modal>
  );
}
