import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { PackageX } from 'lucide-react';
import { SHORTAGE_LIMITS, shortageSchema } from '@3allmoda/shared';
import { Button, Field, Input, Modal, TextArea, applyServerErrors, notifyError } from '@3allmoda/ui';
import { useAddShortageMutation } from '../../orders/ordersApi';

const QUICK = ['القطعة مجتش خالص', 'جت ناقصة قطعة', 'جت بمقاس غلط', 'جت بلون غلط', 'جت تالفة'];

/**
 * «سجّل نقص» — anyone in the company writes what is missing and how many pieces. Team only: the customer never sees it.
 */
export function AddShortageDialog({ order, open, onClose }) {
  const [addShortage] = useAddShortageMutation();
  const {
    register,
    handleSubmit,
    setValue,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(shortageSchema), defaultValues: { what: '', qty: 1 } });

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
      if (!applyServerErrors(err, setError, ['what', 'qty'])) notifyError(err);
    }
  });

  return (
    <Modal
      open={open}
      onClose={close}
      icon={PackageX}
      title={`تسجيل نقص في طلب ${order.code}`}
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
