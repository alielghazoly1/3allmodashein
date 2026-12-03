import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { BadgeCheck, Check, ZoomIn } from 'lucide-react';
import { formatMoney, parseAmount, verifyPaymentSchema } from '@3allmoda/shared';
import { Button, Field, Modal, RemoteImage, TextArea, applyServerErrors, cn, notifyError } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { useVerifyPaymentMutation } from '../ordersApi';

const toNumber = (value) => {
  const number = parseAmount(value);
  return Number.isFinite(number) ? number : null;
};

/** Accountant confirms the money arrived: amount received (+ optional order cost). */
export function VerifyPaymentDialog({ order, open, onClose, onViewReceipt }) {
  const [verifyPayment] = useVerifyPaymentMutation();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(verifyPaymentSchema),
    defaultValues: { receivedAmount: '', orderCost: '', note: '' },
  });
  const [received, cost] = useWatch({ control, name: ['receivedAmount', 'orderCost'] });
  const profit = toNumber(received) != null && toNumber(cost) != null ? toNumber(received) - toNumber(cost) : null;

  const close = () => {
    reset();
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      await verifyPayment({ id: order.id, ...values }).unwrap();
      toast.success('تم تأكيد الدفع — العميل هيشوف التحديث فوراً');
      close();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['receivedAmount', 'orderCost', 'note'])) notifyError(err);
    }
  });

  return (
    <Modal
      open={open}
      onClose={close}
      icon={BadgeCheck}
      title="تأكيد عملية الدفع"
      description={`طلب ${order.code} — ${order.customer?.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            إلغاء
          </Button>
          <Button type="submit" form="verify-payment-form" variant="success" icon={Check} loading={isSubmitting}>
            تأكيد الدفع
          </Button>
        </>
      }
    >
      <form id="verify-payment-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {order.receipt && (
          <button
            type="button"
            onClick={onViewReceipt}
            className="group relative block h-40 w-full overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line"
            aria-label="تكبير صورة الوصل"
          >
            <RemoteImage src={order.receipt.thumbUrl} alt="وصل الدفع" className="absolute inset-0 size-full" imgClassName="object-top" />
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-linear-to-t from-ink/70 to-transparent py-2.5 text-sm font-semibold text-white opacity-90">
              <ZoomIn className="size-4" /> تكبير الوصل
            </span>
          </button>
        )}

        <Field label="المبلغ اللي وصل فعلاً" htmlFor="receivedAmount" error={errors.receivedAmount?.message} hint="المبلغ اللي اتأكدت إنه نزل في الحساب.">
          <MoneyInput id="receivedAmount" autoFocus invalid={Boolean(errors.receivedAmount)} {...register('receivedAmount')} />
        </Field>

        <Field label="تكلفة الطلب" htmlFor="orderCost" optional error={errors.orderCost?.message} hint="تكلفة شراء المنتجات — بتتحسب منها الأرباح، وممكن تسجلها بعدين.">
          <MoneyInput id="orderCost" invalid={Boolean(errors.orderCost)} {...register('orderCost')} />
        </Field>

        {profit != null && (
          <div className={cn('flex items-center justify-between rounded-2xl px-4 py-3 text-sm', profit >= 0 ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900')}>
            <span>صافي الربح المتوقع</span>
            <b className="text-base">{formatMoney(profit)}</b>
          </div>
        )}

        <Field label="رسالة للعميل" htmlFor="verifyNote" optional error={errors.note?.message}>
          <TextArea id="verifyNote" rows={2} className="min-h-20" placeholder="مثلاً: وصلنا المبلغ، شكراً ليك 🌸" {...register('note')} />
        </Field>
      </form>
    </Modal>
  );
}
