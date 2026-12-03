import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { CircleX } from 'lucide-react';
import { rejectPaymentSchema } from '@3allmoda/shared';
import { Button, Field, Modal, TextArea, applyServerErrors, notifyError } from '@3allmoda/ui';
import { useRejectPaymentMutation } from '../ordersApi';

const QUICK_REASONS = [
  'صورة الوصل مش واضحة',
  'المبلغ لسه موصلش للحساب',
  'المبلغ اللي وصل أقل من المطلوب',
  'الوصل ده مستخدم في طلب تاني',
];

export function RejectDialog({ order, open, onClose }) {
  const [rejectPayment] = useRejectPaymentMutation();
  const {
    register,
    handleSubmit,
    setValue,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(rejectPaymentSchema), defaultValues: { reason: '' } });

  const close = () => {
    reset();
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      await rejectPayment({ id: order.id, ...values }).unwrap();
      toast.success('تم رفض الدفع — العميل هيشوف السبب ويقدر يرفع وصل جديد');
      close();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['reason'])) notifyError(err);
    }
  });

  return (
    <Modal
      open={open}
      onClose={close}
      icon={CircleX}
      title="رفض عملية الدفع"
      description="السبب هيظهر للعميل، وهيقدر يرفع صورة وصل جديدة."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            إلغاء
          </Button>
          <Button type="submit" form="reject-form" variant="danger" icon={CircleX} loading={isSubmitting}>
            رفض الدفع
          </Button>
        </>
      }
    >
      <form id="reject-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {QUICK_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              onClick={() => setValue('reason', reason, { shouldValidate: true })}
              className="rounded-full border border-line bg-cream-50 px-3 py-1.5 text-xs font-semibold text-ink-soft transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800"
            >
              {reason}
            </button>
          ))}
        </div>
        <Field label="سبب الرفض" htmlFor="reason" error={errors.reason?.message}>
          <TextArea id="reason" rows={3} autoFocus invalid={Boolean(errors.reason)} placeholder="اكتب السبب بوضوح للعميل" {...register('reason')} />
        </Field>
      </form>
    </Modal>
  );
}
