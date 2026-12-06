import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { BadgeCheck, Check, ZoomIn } from 'lucide-react';
import { verifyPaymentSchema } from '@3allmoda/shared';
import { Button, Field, Modal, RemoteImage, applyServerErrors, notifyError } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { useVerifyPaymentMutation } from '../ordersApi';

/** The payment reviewer confirms the money arrived: the amount received (EGP), and the order's price on SHEIN (SAR). */
export function VerifyPaymentDialog({ order, open, onClose, onViewReceipt }) {
  const [verifyPayment] = useVerifyPaymentMutation();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(verifyPaymentSchema),
    defaultValues: { receivedAmount: '', orderPriceSar: '' },
  });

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
      if (!applyServerErrors(err, setError, ['receivedAmount', 'orderPriceSar'])) notifyError(err);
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

        <Field
          label="سعر الأوردر بالريال السعودي"
          htmlFor="orderPriceSar"
          optional
          error={errors.orderPriceSar?.message}
          hint="سعر الطلب على شين بالريال — تقدر تكتبه بعدين من كارت الدفع."
        >
          <MoneyInput id="orderPriceSar" currency="SAR" invalid={Boolean(errors.orderPriceSar)} {...register('orderPriceSar')} />
        </Field>
      </form>
    </Modal>
  );
}
