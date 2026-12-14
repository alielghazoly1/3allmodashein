import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { PencilLine, Save } from 'lucide-react';
import { updatePaymentSchema } from '@3allmoda/shared';
import { Button, Modal, applyServerErrors, notifyError } from '@3allmoda/ui';
import { useUpdatePaymentMutation } from '../ordersApi';
import { ReceivedAmountField } from '../payment/ReceivedAmountField';

const FIELDS = ['receivedAmount'];
const asText = (value) => (value == null ? '' : String(value));

/** The payment reviewer corrects the amount received (the price, its rate and the count are «مسؤول التسعير»'s). */
export function EditPaymentDialog({ order, open, onClose }) {
  const [updatePayment] = useUpdatePaymentMutation();
  const payment = order.payment ?? {};
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(updatePaymentSchema),
    values: { receivedAmount: asText(payment.receivedAmount) },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updatePayment({ id: order.id, ...values }).unwrap();
      toast.success('اتحفظ المبلغ اللي وصل — والباقي اتحسب تاني');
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
      title="تعديل المبلغ اللي وصل"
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
        <ReceivedAmountField register={register} control={control} errors={errors} payment={payment} idPrefix="edit-payment" />
      </form>
    </Modal>
  );
}
