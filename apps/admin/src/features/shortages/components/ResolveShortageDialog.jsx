import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { CircleCheck } from 'lucide-react';
import { SHORTAGE_LIMITS, shortageResolveSchema } from '@3allmoda/shared';
import { Button, Field, Modal, TextArea, applyServerErrors, notifyError } from '@3allmoda/ui';
import { useUpdateShortageMutation } from '../../orders/ordersApi';

const QUICK = ['رجّعنا تمن القطعة للعميل', 'هتتبعت مع طلب جاي', 'لقيناها في المخزن', 'العميل وافق على بديل', 'العميل متنازل عنها'];

/** «اتحلت» — how the shortage was settled (a refund, sent later…), kept with who settled it. */
export function ResolveShortageDialog({ order, shortage, onClose }) {
  const [updateShortage] = useUpdateShortageMutation();
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(shortageResolveSchema), defaultValues: { resolved: true, resolution: '' } });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const updated = await updateShortage({ id: order.id, shortageId: shortage.id, ...values }).unwrap();
      toast.success(updated.openShortages > 0 ? 'اتقفل النقص' : 'اتقفل النقص — كل نواقص الطلب اتحلت');
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['resolution'])) notifyError(err);
    }
  });

  return (
    <Modal
      open={Boolean(shortage)}
      onClose={onClose}
      icon={CircleCheck}
      title="النقص اتحل"
      description={shortage?.what}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="resolve-shortage-form" icon={CircleCheck} loading={isSubmitting}>
            اتحل
          </Button>
        </>
      }
    >
      <form id="resolve-shortage-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {QUICK.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => setValue('resolution', text, { shouldValidate: true })}
              className="rounded-full border border-line bg-cream-50 px-3 py-1.5 text-xs font-semibold text-ink-soft transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
            >
              {text}
            </button>
          ))}
        </div>
        <Field label="اتحل إزاي؟" htmlFor="shortage-resolution" error={errors.resolution?.message}>
          <TextArea
            id="shortage-resolution"
            rows={3}
            autoFocus
            maxLength={SHORTAGE_LIMITS.maxResolutionLength}
            invalid={Boolean(errors.resolution)}
            placeholder="مثلاً: رجّعنا 350 جنيه للعميل على فودافون كاش"
            {...register('resolution')}
          />
        </Field>
      </form>
    </Modal>
  );
}
