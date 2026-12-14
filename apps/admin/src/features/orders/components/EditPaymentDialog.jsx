import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { PencilLine, Save } from 'lucide-react';
import { updatePaymentSchema } from '@3allmoda/shared';
import { Button, Modal, applyServerErrors, notifyError } from '@3allmoda/ui';
import { useUpdatePaymentMutation } from '../ordersApi';
import { PaymentFields } from '../payment/PaymentFields';

const FIELDS = ['receivedAmount', 'orderPriceSar', 'sarRate'];
const asText = (value) => (value == null ? '' : String(value));

/** Correcting an order's amounts: the same three numbers as the confirmation, the balance worked out again live. */
export function EditPaymentDialog({ order, open, onClose }) {
  const [updatePayment] = useUpdatePaymentMutation();
  const payment = order.payment ?? {};
  const {
    register,
    control,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(updatePaymentSchema),
    values: { receivedAmount: asText(payment.receivedAmount), orderPriceSar: asText(payment.orderPriceSar), sarRate: asText(payment.sarRate) },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updatePayment({ id: order.id, ...values }).unwrap();
      toast.success('اتحفظت المبالغ — والباقي اتحسب تاني');
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError, FIELDS)) notifyError(err);
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={PencilLine}
      title="تعديل مبالغ الطلب"
      description={`طلب ${order.code}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="edit-payment-form" icon={Save} loading={isSubmitting} disabled={!isDirty}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="edit-payment-form" onSubmit={onSubmit} noValidate>
        <PaymentFields register={register} control={control} setValue={setValue} errors={errors} idPrefix="edit-payment" />
      </form>
    </Modal>
  );
}
