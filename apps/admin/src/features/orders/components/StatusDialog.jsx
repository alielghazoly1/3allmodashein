import { useState } from 'react';
import { toast } from 'sonner';
import { House, Truck, Warehouse } from 'lucide-react';
import { ORDER_STATUS as S } from '@3allmoda/shared';
import { Button, Field, Modal, TextArea, notifyError } from '@3allmoda/ui';
import { useUpdateStatusMutation } from '../ordersApi';

const COPY = {
  [S.IN_WAREHOUSE]: {
    icon: Warehouse,
    title: 'تأكيد وصول الطلب للمخزن',
    description: 'العميل هيشوف إن طلبه وصل مخازننا وفي انتظار الفرز.',
    placeholder: 'رسالة للعميل (اختياري)',
    confirm: 'وصل المخزن',
  },
  [S.SHIPPING]: {
    icon: Truck,
    title: 'تسليم الطلب لشركة الشحن',
    description: 'العميل هيشوف إن طلبه في الطريق إليه — ومعاه صورة البوليصة لو رفعتها من كارت «الشحن».',
    placeholder: 'مثلاً: اسم شركة الشحن ورقم البوليصة',
    confirm: 'تم التسليم للشحن',
  },
  [S.DELIVERED]: {
    icon: House,
    title: 'تأكيد توصيل الطلب',
    description: 'الطلب هيتقفل على إنه وصل للعميل.',
    placeholder: 'رسالة للعميل (اختياري)',
    confirm: 'تم التوصيل',
  },
};

/** Simple steps that only need a confirmation and an optional note for the customer. */
export function StatusDialog({ order, status, open, onClose }) {
  const [note, setNote] = useState('');
  const [updateStatus, { isLoading }] = useUpdateStatusMutation();
  const copy = COPY[status];
  if (!copy) return null;

  const close = () => {
    setNote('');
    onClose();
  };

  const confirm = async () => {
    try {
      await updateStatus({ id: order.id, status, ...(note.trim() && { note: note.trim() }) }).unwrap();
      toast.success('تم تحديث حالة الطلب');
      close();
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      icon={copy.icon}
      title={copy.title}
      description={`طلب ${order.code} — ${copy.description}`}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            إلغاء
          </Button>
          <Button onClick={confirm} loading={isLoading} icon={copy.icon}>
            {copy.confirm}
          </Button>
        </>
      }
    >
      <Field label="ملاحظة" htmlFor="statusNote" optional>
        <TextArea id="statusNote" rows={3} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder={copy.placeholder} />
      </Field>
    </Modal>
  );
}
