import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { PencilLine, Save } from 'lucide-react';
import { updatePaymentSchema } from '@3allmoda/shared';
import { Button, Field, Modal, applyServerErrors, notifyError } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { useUpdatePaymentMutation } from '../ordersApi';

const asText = (value) => (value == null ? '' : String(value));

export function EditPaymentDialog({ order, open, onClose }) {
  const [updatePayment] = useUpdatePaymentMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(updatePaymentSchema),
    values: { receivedAmount: asText(order.payment?.receivedAmount), orderPriceSar: asText(order.payment?.orderPriceSar) },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updatePayment({ id: order.id, ...values }).unwrap();
      toast.success('تم حفظ المبالغ');
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['receivedAmount', 'orderPriceSar'])) notifyError(err);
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
          <Button type="submit" form="edit-payment-form" icon={Save} loading={isSubmitting}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="edit-payment-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="المبلغ الواصل" htmlFor="editReceived" error={errors.receivedAmount?.message}>
          <MoneyInput id="editReceived" invalid={Boolean(errors.receivedAmount)} {...register('receivedAmount')} />
        </Field>
        <Field label="سعر الأوردر بالريال السعودي" htmlFor="editPriceSar" error={errors.orderPriceSar?.message}>
          <MoneyInput id="editPriceSar" currency="SAR" invalid={Boolean(errors.orderPriceSar)} {...register('orderPriceSar')} />
        </Field>
      </form>
    </Modal>
  );
}
